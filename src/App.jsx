import { useEffect, useMemo, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { Sidebar } from "./components/Sidebar/Sidebar";
import { Chat } from "./components/Chat/Chat";
import { Assistant } from "./components/Assistant/Assistant";
import { Theme } from "./components/Theme/Theme";
import styles from "./App.module.css";

import { initAuth, db, now } from "./lib/firebase";
import { doc, setDoc, collection, addDoc } from "firebase/firestore";

function App() {
  const [assistant, setAssistant] = useState();
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState();

  const [uid, setUid] = useState(null);

  const lastCountsRef = useRef({}); 

  const activeChatMessages = useMemo(
    () => chats.find(({ id }) => id === activeChatId)?.messages ?? [],
    [chats, activeChatId]
  );

  useEffect(() => {
    const unsub = initAuth((user) => setUid(user.uid));
    return () => unsub && unsub();
  }, []);

  useEffect(() => {
    handleNewChatCreate();
  }, []);

  function handleAssistantChange(newAssistant) {
    setAssistant(newAssistant);
  }

  async function handleChatMessagesUpdate(id, messages) {
    const derivedTitle =
      messages?.[0]?.content?.trim()?.split(/\s+/).slice(0, 7).join(" ") ||
      null;

    setChats((prevChats) =>
      prevChats.map((chat) =>
        chat.id === id
          ? {
              ...chat,
              title: chat.title ?? derivedTitle,
              messages,
            }
          : chat
      )
    );

    try {
      if (!uid) return;

      const chatRef = doc(db, "users", uid, "chats", id);

      const base = { createdAt: now(), updatedAt: now() };
      const payload =
        derivedTitle != null
          ? { ...base, title: derivedTitle }
          : { ...base };

      await setDoc(chatRef, payload, { merge: true });

      const prevCount = lastCountsRef.current[id] ?? 0;
      const newOnes = messages.slice(prevCount);

      if (newOnes.length > 0) {
        const msgsCol = collection(db, "users", uid, "chats", id, "messages");
        for (const m of newOnes) {
          if (!m?.content) continue;
          await addDoc(msgsCol, {
            role: m.role || "user",
            content: m.content,
            createdAt: now(),
          });
        }
        lastCountsRef.current[id] = messages.length;

        await setDoc(chatRef, { updatedAt: now() }, { merge: true });
      }
    } catch (err) {
      console.error("Failed to mirror messages to Firestore:", err);
    }
  }

  async function handleNewChatCreate() {
    const id = uuidv4();

    setActiveChatId(id);
    setChats((prevChats) => [...prevChats, { id, title: null, messages: [] }]);
    lastCountsRef.current[id] = 0;

    // Firestore (لو متسجّل)
    try {
      if (uid) {
        const chatRef = doc(db, "users", uid, "chats", id);
        await setDoc(
          chatRef,
          {
            title: null, // ما منكتب عنوان؛ رح ينعمل من أول رسالة
            createdAt: now(),
            updatedAt: now(),
          },
          { merge: true }
        );
      }
    } catch (err) {
      console.error("Failed to create chat in Firestore:", err);
    }
  }

  // 🔀 تغيير المحادثة النشطة + تنظيف المحادثات الفارغة محليًا (كما في كودك)
  function handleActiveChatIdChange(id) {
    setActiveChatId(id);
    setChats((prevChats) =>
      prevChats.filter(({ messages }) => messages.length > 0)
    );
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
          {chats.map((chat) => (
            <Chat
              key={chat.id}
              assistant={assistant}
              isActive={chat.id === activeChatId}
              chatId={chat.id}
              chatMessages={chat.messages}
              onChatMessagesUpdate={handleChatMessagesUpdate}
            />
          ))}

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