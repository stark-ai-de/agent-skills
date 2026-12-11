# stark AI Focus user guide

Choose conversational Focus, Bionic Reading emphasis or Reader for selected text. Focus mode and Bionic Reading can be toggled independently. Reader needs a compatible host that can display the interactive view.

## Install with ChatGPT

Check the [Focus listing information](../../../docs/listing/openai/stark-ai-focus.md) for the current connection and review instructions. Where your host offers the product, select stark AI Focus and confirm the advertised Reader tools. Availability depends on the host and account. In a chat, try “Show my Focus options.”

## Use Focus and Bionic Reading

Enable Focus and Bionic Reading independently in the current conversation. Installation alone does not enable either preference. Once the plugin is available in your host, select or mention stark AI Focus and try one of these prompts:

| Goal                                     | Example prompt                              |
| ---------------------------------------- | ------------------------------------------- |
| See the choices before enabling anything | “Show my Focus options.”                    |
| Enable adaptive presentation             | “Enable adaptive replies in this chat.”     |
| Select a profile manually                | “Use the I Have ADHD profile in this chat.” |
| Enable prefix emphasis independently     | “Enable Bionic Reading in this chat.”       |
| Inspect the current preferences          | “Show my Focus status.”                     |

Ask to turn Focus or Bionic Reading off to change only the named preference. Conversational Bionic formatting is best effort and is designed to preserve code, links and exact output. These prompts do not configure other chats.

For a single passage, open the Reader:

```text
Open the stark AI Focus Reader for this text only: Grüße aus Köln – Äpfel & Öl.
```

Compare the original with formatted text, adjust emphasis, reset the Reader settings and copy Markdown. The interactive Reader requires host support for MCP Apps. If the view is unavailable, or you only want formatted text, use:

```text
Format this passage without opening Reader: Grüße aus Köln – Äpfel & Öl.
```

Reader controls affect only the supplied passage. Neither opening Reader nor formatting a passage enables Focus or Bionic Reading for the conversation.

## Update, disable or remove

Use the host's plugin controls to update or remove the integration. Ask Focus to turn off adaptive replies or Bionic Reading to change the corresponding conversation preference. For unexpected formatting, ask which mode is active and specify the passage you want formatted.

See the [German modes guide](https://stark-ai-de.github.io/agent-skills/plugins/stark-ai-focus/modi/) and [Focus support](https://stark-ai-de.github.io/agent-skills/support/#focus).
