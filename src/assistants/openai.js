import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: import.meta.env.VITE_OPEN_AI_API_KEY,
  dangerouslyAllowBrowser: true,
});

export class Assistant {
  #client;
  #model;

  constructor(model = "gpt-4o-mini", client = openai) {
    this.#client = client;
    this.#model = model;
  }

  #buildRequest(content, history, stream = false) {
    return {
      model: this.#model,
      messages: [...history, { content, role: "user" }],
      stream, 
    };
  }

  async chat(content, history) {
    try {
      const result = await this.#client.chat.completions.create(
        this.#buildRequest(content, history)
      );
      return result.choices[0].message.content;
    } catch (error) {
      throw this.#parseError(error);
    }
  }

  async *chatStream(content, history) {
    try {
      const result = await this.#client.chat.completions.create(
        this.#buildRequest(content, history, true)
      );

      for await (const chunk of result) {
        yield chunk.choices[0]?.delta?.content || "";
      }
    } catch (error) {
      throw this.#parseError(error);
    }
  }

  #parseError(error) {
    return error;
  }
}