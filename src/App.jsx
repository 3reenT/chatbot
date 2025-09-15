import { useEffect, useMemo, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { Sidebar } from "./components/Sidebar/Sidebar";
import { Chat } from "./components/Chat/Chat";
import { Assistant } from "./components/Assistant/Assistant";
import { Theme } from "./components/Theme/Theme";
import styles from "./App.module.css";
import { initAuth, db, now } from "./lib/firebase";
import {
  doc,
  setDoc,
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  onSnapshot,
  where,
} from "firebase/firestore";

function pickModelInfo(assistant) {
  const nameLike = assistant?.name || assistant?.label || assistant?.title || "";

  const model =
    assistant?.modelId ??
    assistant?.model ??
    assistant?.selectedModel ??
    assistant?.value ??
    assistant?.id ??
    (typeof assistant === "string" ? assistant : null) ??
    "unknown";

  const providerExplicit = assistant?.provider || assistant?.vendor;
  let provider = providerExplicit;
  if (!provider) {
    const n = String(nameLike).toLowerCase();
    if (/openai|open ai|gpt/.test(n)) provider = "openai";
    else if (/google|gemini|palm/.test(n)) provider = "googleai";
    else if (/anthropic|claude/.test(n)) provider = "anthropic";
  }

  return { model, provider };
}

function App() {
  const [assistant, setAssistant] = useState();
  const [chats, setChats] = useState([]);      
  const [activeChatId, setActiveChatId] = useState();
  const [uid, setUid] = useState(null);

  const lastCountsRef = useRef({});
  const createdInitialRef = useRef(false);

  useEffect(() => {
    const unsub = initAuth((user) => setUid(user.uid));
    return () => unsub && unsub();
  }, []);

  useEffect(() => {
    if (!uid) return;

    (async () => {
      try {
        const baseRef = collection(db, "users", uid, "chats");

        let snap;
        try {
          const q1 = query(
            baseRef,
            where("messageCount", ">", 0),
            orderBy("updatedAt", "desc")
          );
          snap = await getDocs(q1);
        } catch {
          const q2 = query(baseRef, orderBy("updatedAt", "desc"));
          const s = await getDocs(q2);
          const filtered = s.docs.filter(
            (d) => (d.data()?.messageCount ?? 0) > 0 || d.data()?.title != null
          );
          snap = { docs: filtered };
        }

        const list = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
          messages: [], 
        }));

        setChats(list);

        if (!activeChatId && list.length > 0) {
          setActiveChatId((old) => old ?? list[0].id);
        }
      } catch (err) {
        console.error("Failed to load non-empty chats:", err);
      }
    })();
  }, [uid]); 

  useEffect(() => {
    if (createdInitialRef.current) return;
    createdInitialRef.current = true;
    handleNewChatCreate();
  }, []);

  useEffect(() => {
    if (!uid || !activeChatId) return;

    const msgsRef = collection(db, "users", uid, "chats", activeChatId, "messages");
    const q = query(msgsRef, orderBy("createdAt", "asc"));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const msgs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setChats((prev) =>
          prev.map((c) => (c.id === activeChatId ? { ...c, messages: msgs } : c))
        );
        lastCountsRef.current[activeChatId] = msgs.length;
      },
      (err) => console.error("Failed to listen messages:", err)
    );

    return () => unsub();
  }, [uid, activeChatId]);

  const activeChatInList = useMemo(
    () => chats.find((c) => c.id === activeChatId),
    [chats, activeChatId]
  );

  const displayChat =
    activeChatInList || (activeChatId ? { id: activeChatId, messages: [] } : null);

  const activeChatMessages = displayChat?.messages ?? [];

  function handleAssistantChange(newAssistant) {
    setAssistant(newAssistant);
  }

  async function handleChatMessagesUpdate(id, messages) {
    const derivedTitle =
      messages?.[0]?.content?.trim()?.split(/\s+/).slice(0, 7).join(" ") || null;

    setChats((prevChats) =>
      prevChats.map((chat) =>
        chat.id === id
          ? { ...chat, title: chat.title ?? derivedTitle, messages }
          : chat
      )
    );

    try {
      if (!uid) return;

      const chatRef = doc(db, "users", uid, "chats", id);

      const base = { createdAt: now(), updatedAt: now() };
      const payload =
        derivedTitle != null ? { ...base, title: derivedTitle } : { ...base };
      await setDoc(chatRef, payload, { merge: true });

      const { model: selectedModelId, provider: selectedProvider } = pickModelInfo(assistant);

      const prevCount = lastCountsRef.current[id] ?? 0;
      const newOnes = messages.slice(prevCount);

      if (newOnes.length > 0) {
        const msgsCol = collection(db, "users", uid, "chats", id, "messages");
        for (const m of newOnes) {
          if (!m?.content) continue;

          const isAssistant = (m.role ?? "user") === "assistant";

          await addDoc(msgsCol, {
            role: m.role || "user",
            content: m.content,
            createdAt: now(),

            ...(isAssistant
              ? {
                  model: m.model ?? selectedModelId,
                  ...(selectedProvider ? { provider: m.provider ?? selectedProvider } : {}),
                }
              : {}),
          });
        }

        lastCountsRef.current[id] = messages.length;

        await setDoc(
          chatRef,
          {
            updatedAt: now(),
            messageCount: messages.length,
            currentModel: selectedModelId,
            ...(selectedProvider ? { currentProvider: selectedProvider } : {}),
          },
          { merge: true }
        );

        setChats((prev) => {
          const exists = prev.some((c) => c.id === id);
          if (exists) return prev;
          return [
            {
              id,
              title: derivedTitle,
              messageCount: messages.length,
              messages,
            },
            ...prev,
          ];
        });
      }
    } catch (err) {
      console.error("Failed to mirror messages to Firestore:", err);
    }
  }

  async function handleNewChatCreate() {
    const id = uuidv4();

    setActiveChatId(id);
    lastCountsRef.current[id] = 0;

    try {
      if (uid) {
        const chatRef = doc(db, "users", uid, "chats", id);
        await setDoc(
          chatRef,
          {
            title: null,
            createdAt: now(),
            updatedAt: now(),
            messageCount: 0,
          },
          { merge: true }
        );
      }
    } catch (err) {
      console.error("Failed to create chat in Firestore:", err);
    }
  }

  function handleActiveChatIdChange(id) {
    setActiveChatId(id);
  }

  return (
    <div className={styles.App}>
      <header className={styles.Header}>
        <img className={styles.Logo} src="/chat-bot.png" />
        <h2 className={styles.Title}>AI Chatbot</h2>
      </header>

      <div className={styles.Content}>
        <Sidebar
          chats={chats}                     
          activeChatId={activeChatId}
          activeChatMessages={activeChatMessages}
          onActiveChatIdChange={handleActiveChatIdChange}
          onNewChatCreate={handleNewChatCreate}
        />

        <main className={styles.Main}>
          {displayChat && (
            <Chat
              key={displayChat.id}
              assistant={assistant}
              isActive
              chatId={displayChat.id}
              chatMessages={displayChat.messages}
              onChatMessagesUpdate={handleChatMessagesUpdate}
            />
          )}

          <div className={styles.Configuration}>
            <Assistant onAssistantChange={handleAssistantChange} />
            <Theme />
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;