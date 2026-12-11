const cdata = function cdata(text) {
  return String(text).replaceAll("]]>", "]]]]><![CDATA[>");
};

const outputInstructions = function outputInstructions(payload) {
  const sections = [
    "You are being invoked through a local OpenAI-compatible Chat Completions gateway.",
    "Return only the final assistant message that should be sent back to the API client.",
    "Do not include internal logs, command traces, hidden reasoning, JSON event metadata, or gateway implementation details.",
  ];

  if (payload.max_tokens || payload.max_completion_tokens) {
    sections.push(
      `The caller requested at most ${payload.max_completion_tokens ?? payload.max_tokens} completion tokens. Treat this as a best-effort length limit.`,
    );
  }

  if (payload.response_format?.type === "json_object") {
    sections.push("The final assistant message must be valid JSON. Do not wrap it in Markdown.");
  }

  if (payload.response_format?.type === "json_schema") {
    sections.push("The final assistant message must conform to the provided JSON schema.");
  }

  sections.push("The following is the conversation:");

  return sections;
};

export const compilePrompt = function compilePrompt(
  config,
  payload,
  { contentToText, GatewayError },
) {
  const sections = outputInstructions(payload);

  for (const message of payload.messages) {
    sections.push(
      `<message role="${message.role}">\n<![CDATA[\n${cdata(contentToText(config, message.content, "messages.content"))}\n]]>\n</message>`,
    );
  }

  const prompt = `${sections.join("\n\n")}\n`;

  if (prompt.length > config.server.max_prompt_chars) {
    throw new GatewayError(413, "Compiled prompt is too large", "prompt_too_large");
  }

  return prompt;
};
