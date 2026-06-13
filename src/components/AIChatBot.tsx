import React, { useState, useRef, useEffect } from "react";
import { MessageSquare, Send, X, Sparkles, Loader2, ArrowRight } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ChatMessage, Product } from "../types";

interface AIChatBotProps {
  products: Product[];
  onAddProductToCart?: (product: Product) => void;
}

export default function AIChatBot({ products, onAddProductToCart }: AIChatBotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "bot-welcome",
      role: "model",
      text: "Greetings. I am your salma-faruz e-commerce assistant. How can I guide your discovery of our exclusive collection today?",
      createdAt: new Date().toISOString(),
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auto scroll to chat bottom
  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: "user",
      text: inputText,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/gemini/assistant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: userMsg.text,
          context: products.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            price: p.price,
            category: p.category,
            stock: p.stock,
          })),
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to receive response from Gemini service.");
      }

      const data = await response.json();
      
      const botMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: "model",
        text: data.text || "I was unable to formulate a response. Please try reframing your query.",
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch (error: any) {
      console.error("AI assistant talk error:", error);
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-err-${Date.now()}`,
          role: "model",
          text: "I am having difficulty reaching my creative center right now. Please verify that your API Key is configure in Settings.",
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  // Extract products mentioned in bot reply to give interactive "add to cart" shortcuts
  const getSuggestedProducts = (text: string): Product[] => {
    const matched: Product[] = [];
    const lowerText = text.toLowerCase();
    products.forEach((p) => {
      if (lowerText.includes(p.name.toLowerCase()) || lowerText.includes(p.id.toLowerCase())) {
        matched.push(p);
      }
    });
    return matched;
  };

  return (
    <>
      {/* Floating Action Badge */}
      <button
        id="aura-chat-trigger"
        onClick={() => setIsOpen((prev) => !prev)}
        className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 border border-slate-700 text-white shadow-2xl hover:scale-110 active:scale-95 transition-all duration-200 cursor-pointer"
        title="Chat with salma-faruz Assistant"
      >
        <AnimatePresence mode="wait">
          {isOpen ? (
            <motion.div
              key="close"
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 90, opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <X className="h-6 w-6" />
            </motion.div>
          ) : (
            <motion.div
              key="chat"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              className="relative"
            >
              <MessageSquare className="h-6 w-6 text-slate-100" />
              <div className="absolute -top-1 -right-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-indigo-500 animate-ping" />
            </motion.div>
          )}
        </AnimatePresence>
      </button>

      {/* Slide / Pop Chat Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="aura-chat-panel"
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.95 }}
            transition={{ type: "spring", damping: 25, stiffness: 350 }}
            className="fixed bottom-24 right-6 z-40 flex h-[500px] w-96 flex-col overflow-hidden rounded-3xl border border-white/60 bg-white/75 backdrop-blur-xl shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between bg-slate-900 px-4 py-3 text-white">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">
                  <Sparkles className="h-4.5 w-4.5 text-indigo-400" />
                </div>
                <div>
                  <h3 className="font-sans font-medium text-sm text-slate-100">salma-faruz Assistant</h3>
                  <div className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="font-mono text-[10px] text-slate-400">Gemini Active</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Message Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                const suggested = !isUser ? getSuggestedProducts(msg.text) : [];
                return (
                  <div key={msg.id} className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                        isUser
                          ? "bg-slate-900 text-slate-100 rounded-tr-sm"
                          : "bg-slate-100 text-slate-800 rounded-tl-sm border border-slate-200"
                      }`}
                    >
                      <p className="whitespace-pre-line">{msg.text}</p>
                    </div>

                    {/* Interactive suggestions helper */}
                    {suggested.length > 0 && onAddProductToCart && (
                      <div className="mt-2 flex flex-col gap-1.5 self-stretch pl-2">
                        <span className="font-sans text-[10px] text-slate-400 font-medium">Interactions available:</span>
                        {suggested.slice(0, 2).map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-2 text-xs shadow-sm"
                          >
                            <div className="flex items-center gap-2">
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="h-8 w-8 rounded object-cover bg-slate-50"
                              />
                              <div>
                                <p className="font-semibold text-slate-700 truncate max-w-[120px]">{item.name}</p>
                                <p className="font-mono text-[10px] text-slate-500">${item.price.toFixed(2)}</p>
                              </div>
                            </div>
                            <button
                              onClick={() => {
                                if (item.stock > 0) {
                                  onAddProductToCart(item);
                                }
                              }}
                              disabled={item.stock === 0}
                              className={`flex items-center gap-1 rounded bg-slate-905 px-2 py-1 text-[10px] font-medium text-slate-800 border border-slate-300 hover:bg-slate-100 disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer`}
                            >
                              Add to Card
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {isLoading && (
                <div className="flex items-center gap-2 text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
                  <span className="font-sans text-xs">Formulating dynamic response...</span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input Form */}
            <form onSubmit={handleSend} className="border-t border-slate-150 p-3 bg-white">
              <div className="flex items-center gap-2 rounded-xl border border-slate-250 px-3 py-1.5 focus-within:border-slate-800 transition-colors bg-slate-50">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Ask us to find accessories or items..."
                  className="flex-1 bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || isLoading}
                  className="rounded-lg bg-slate-900 p-1.5 text-white hover:bg-slate-800 disabled:opacity-40 disabled:hover:bg-slate-900 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
