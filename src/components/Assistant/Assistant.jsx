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

const DEFAULT_MODELS = {
  openai: "gpt-4o-mini",
  googleai: "gemini-1.5-flash",
  deepseekai: "deepseek-chat",
};

export function Assistant({ onAssistantChange }) {
  const [value, setValue] = useState("openai");

  function handleValueChange(event) {
    setValue(event.target.value);
  }

  useEffect(() => {
    const AssistantClass = assistantMap[value];
    if (!AssistantClass) throw new Error(`Unknown assistant: ${value}`);

    const inst = new AssistantClass();

    inst.provider = value;
    inst.model =
      inst.model ??
      inst.modelId ??
      inst.defaultModel ??
      DEFAULT_MODELS[value] ??
      "unknown";

    if (typeof inst.getModelInfo !== "function") {
      inst.getModelInfo = () => ({
        model: inst.model ?? inst.modelId ?? DEFAULT_MODELS[value] ?? "unknown",
        provider: inst.provider ?? value,
      });
    }

    onAssistantChange(inst);
  }, [value, onAssistantChange]);

  return (
    <div className={styles.Assistant}>
      <span>Assistant:</span>
      <select value={value} onChange={handleValueChange}>
        <option value="openai">Open AI</option>
        <option value="deepseekai">DeepSeek AI</option>
        <option value="googleai">Google AI</option>
      </select>
    </div>
  );
}
