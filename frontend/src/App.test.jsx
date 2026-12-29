import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import App from "./App";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function ask() {
  render(<App />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Explain UCI" } });
  fireEvent.click(screen.getByText("Send"));
}

it("sends a question and renders safe Markdown and a code block", async () => {
  const content = "Use `uci`\n\n```cpp\nint main() {}\n```\n![pixel](https://example.com/img)";
  const request = vi.fn(async () => Response.json({ completion: { choices: [{ message: { content } }] } }));
  vi.stubGlobal("fetch", request);
  ask();
  expect(await screen.findByText("Copy")).toBeInTheDocument();
  expect(screen.getByText("uci").tagName).toBe("CODE");
  expect(screen.queryByRole("img")).toBeNull();
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ messages: [{ role: "user", content: "Explain UCI" }] });
});

it("keeps the question available for retry when throttled", async () => {
  vi.stubGlobal("fetch", async () => new Response("", { status: 429 }));
  ask();
  expect(await screen.findByText(/Too many messages/)).toBeInTheDocument();
  expect(screen.getByRole("textbox")).toHaveValue("Explain UCI");
});
