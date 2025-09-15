import { useEffect, useState } from "react";
import styles from "./Chat.module.css";
import { Messages } from "../Messages/Messages";
import { Controls } from "../Controls/Controls";

export function Chat({
  assistant,
  isActive = false,
  chatId,
  chatMessages = [],
  onChatMessagesUpdate,
}) {
  const [messages, setMessages] = useState(chatMessages);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    setMessages(chatMessages);
    if (assistant?.name === "googleai" && typeof assistant.createChat === "function") {
      try { assistant.createChat(chatMessages); } catch { /* noop */ }
    }
  }, [chatId]);

  useEffect(() => {
    setMessages(chatMessages);
  }, [chatMessages]);

  async function* getStream(prompt, history) {
    if (typeof assistant?.stream === "function") {
      const s = await assistant.stream(prompt, history);
      if (s && s[Symbol.asyncIterator]) {
        for await (const chunk of s) yield chunk;
        return;
      }
    }
    if (typeof assistant?.chatStream === "function") {
      const s = await assistant.chatStream(prompt, history);
      if (s && s[Symbol.asyncIterator]) {
        for await (const chunk of s) yield chunk;
        return;
      }
    }
    const full =
      (await assistant?.chat?.(prompt, history)) ??
      "";
    yield full;
  }

  function chunkText(chunk) {
    if (typeof chunk === "string") return chunk;
    if (chunk?.content) return String(chunk.content);
    if (chunk?.delta?.content) return String(chunk.delta.content);
    if (chunk?.token) return String(chunk.token);
    if (chunk?.text) return String(chunk.text);
    return "";
  }

  async function handleSend(content) {
    if (!content?.trim()) return;
    if (!assistant || !isActive) return;

    setIsSending(true);

    const withUser = [...messages, { role: "user", content }];
    setMessages(withUser);
    onChatMessagesUpdate(chatId, withUser);

    let local = [...withUser, { role: "assistant", content: "" }];
    setMessages(local);

    const historyForModel = withUser.map(({ role, content }) => ({ role, content }));

    try {
      for await (const chunk of getStream(content, historyForModel)) {
        const piece = chunkText(chunk);
        if (!piece) continue;

        local = [...local];
        const last = local[local.length - 1];
        local[local.length - 1] = {
          ...last,
          content: (last.content || "") + piece,
        };
        setMessages(local);
      }

      onChatMessagesUpdate(chatId, local);
    } catch (err) {
      local = [...local];
      local[local.length - 1] = {
        role: "assistant",
        content: ` Error: ${String(err)}`,
      };
      setMessages(local);
      onChatMessagesUpdate(chatId, local);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className={styles.Chat} data-active={isActive}>
      <Messages chatId={chatId} messages={messages} />
      <Controls
        isDisabled={!assistant || !isActive || isSending}
        onSend={handleSend}
      />
    </div>
  );
}
export default Chat;