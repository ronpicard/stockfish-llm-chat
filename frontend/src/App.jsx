import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import SyntaxHighlighter from "react-syntax-highlighter/dist/esm/prism-light.js";
import cpp from "react-syntax-highlighter/dist/esm/languages/prism/cpp.js";
import python from "react-syntax-highlighter/dist/esm/languages/prism/python.js";
import javascript from "react-syntax-highlighter/dist/esm/languages/prism/javascript.js";
import bash from "react-syntax-highlighter/dist/esm/languages/prism/bash.js";
import vscDarkPlus from "react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus.js";
import "./App.css";

for (const language of [cpp, python, javascript, bash]) {
  SyntaxHighlighter.registerLanguage(language.displayName, language);
}

const API_URL = import.meta.env.CHAT_URL;

function App() {
  const [input, setInput] = useState("");
  const [chat, setChat] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const sendMessage = async () => {
    if (loading || !input.trim()) return;

    const newChat = [...chat, { role: "user", content: input }];
    setChat(newChat);
    setInput("");
    setLoading(true);
    setError("");

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        signal: AbortSignal.timeout(90000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newChat.slice(-11) }),
      });

      if (response.status === 429) {
        setError("Too many messages. Try again in a minute.");
        setInput(input);
        setChat(chat);
        return;
      }
      if (!response.ok) throw new Error("Service unavailable");
      const data = await response.json();
      const reply = data?.completion?.choices?.[0]?.message?.content;
      if (!reply) throw new Error("No reply");
      setChat([...newChat, { role: "assistant", content: reply }]);
    } catch {
      setError("Chat is temporarily unavailable. Please retry.");
      setChat(chat);
      setInput(input);
    } finally {
      setLoading(false);
    }
  };

  const renderMessage = (msg, idx) => (
    <div key={idx} className={`msg ${msg.role}`}>
      <strong>{msg.role === "user" ? "You" : "Bot"}:</strong>
      <ReactMarkdown
        children={msg.content}
        components={{
          img: () => null,
          a: ({ href, children }) => <a href={href} rel="noreferrer noopener" target="_blank">{children}</a>,
          pre({ children }) {
            const code = React.Children.only(children);
            const match = /language-([\w+-]+)/.exec(code.props.className || "");
            const codeString = String(code.props.children).replace(/\n$/, "");
            return (
              <div className="code-block">
                <SyntaxHighlighter style={vscDarkPlus} language={match?.[1] || "cpp"}>
                  {codeString}
                </SyntaxHighlighter>
                <button className="copy-btn" onClick={() => navigator.clipboard.writeText(codeString)}>
                  Copy
                </button>
              </div>
            );
          },
        }}
      />
    </div>
  );

  return (
    <div className="App">
      <header className="App-header">
        <h2>🤖 Stockfish Chatbot (Mistral)</h2>

        <div className="chat-box" style={{ maxWidth: "600px", textAlign: "left" }}>
          {chat.map(renderMessage)}
          {error && <p role="alert">{error}</p>}
        </div>

        <div style={{ marginTop: "1rem" }}>
          <input
            maxLength={2000}
            disabled={loading}
            aria-label="Question"
            onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) sendMessage(); }}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask something..."
            style={{ width: "300px", padding: "8px" }}
          />
          <button
            onClick={sendMessage}
            disabled={loading}
            style={{ marginLeft: "10px", padding: "8px 16px" }}
          >
            {loading ? "..." : "Send"}
          </button>
        </div>
      </header>
    </div>
  );
}

export default App;
