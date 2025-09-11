import { useEffect, useState } from "react";
import { Assistant as OpenAIAssistant } from "../../assistants/openai";
import { Assistant as GoogleAIAssistant } from "../../assistants/googleai";
import { Assistant as DeepSeekAIAssistant } from "../../assistants/deepseekai";

import styles from "./Assistant.module.css";

const assistantMap = {
  openai: OpenAIAssistant,
  googleai: GoogleAIAssistant,
  deepseekai: DeepSeekAIAssistant,

};

export function Assistant({ onAssistantChange }) {
  const [value, setValue] = useState("openai");

  function handleValueChange(event) {
    setValue(event.target.value);
  }

  useEffect(() => {
    const AssistantClass = assistantMap[value];

    if (!AssistantClass) {
      throw new Error(`Unknown assistant: ${value}`);
    }

    onAssistantChange(new AssistantClass());
  }, [value]);

  return (
    <div className={styles.Assistant}>
      <span>Assistant:</span>
      <select defaultValue={value} onChange={handleValueChange}>
        <option value="openai">Open AI</option>
        <option value="deepseekai">DeepSeek AI</option>
        <option value="googleai">Google AI</option>
      </select>
    </div>
  );
}