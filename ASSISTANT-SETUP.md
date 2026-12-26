# Daylight assistant

The published GitHub Pages dashboard includes a built-in helper for planning, tasks, reminders, journals, habits, timers, weather and streaks. It can also read replies aloud where supported. Microphone input is available in browsers that support speech recognition and may use an online speech service.

For AI conversations inside Daylight, use the included companion server:

1. Install a current version of Node.js.
2. Set the \`OPENAI_API_KEY\` environment variable in your terminal to your OpenAI API key. Optionally set \`OPENAI_MODEL\` to a Responses API model available to your account.
3. From this folder, run \`node assistant-server.mjs\`.
4. Open http://localhost:3000 and select **Assistant**.

API usage is billed separately from ChatGPT. The server runs locally by default. GitHub Pages serves static files and cannot run the companion server. To offer AI inside the public dashboard, a separate hosted service and a matching connection from the dashboard are needed. Never put an API key in the dashboard files.

The timer is saved in the browser and resumes from its deadline when the page is reopened. Browser chimes and notifications depend on browser support and permissions; a closed web page cannot reliably deliver them.
