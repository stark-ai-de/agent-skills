# Reader browser qualification

An isolated headless Chromium 155 session loaded the built single-file Reader inside an iframe on a loopback HTTP host. The fixture negotiated the MCP Apps bridge and sent selected Markdown and a formatting result. The accessibility tree showed a formatted paragraph with a strong prefix. Choosing Original showed the exact source passage. Reset requested formatting through the bridge and restored the strong prefix.

This exercise caught a failure missed by the controller and DOM fixtures. JavaScript string replacement interpreted dollar sequences in the bundled dependencies and produced a syntax error before initialization. The build now substitutes literal bundle bytes and checks the module as embedded in HTML. The browser build also drops dependency console calls because the bridge logs include tool arguments and results. The local host emulates the bridge. ChatGPT Chat and Work require separate observations.
