import { useState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { callAIAgent } from '@/utils/aiAgent'
import type { NormalizedAgentResponse } from '@/utils/aiAgent'
import {
  Send,
  MessageSquare,
  X,
  Minus,
  Copy,
  ThumbsUp,
  ThumbsDown,
  Bot,
  User as UserIcon,
  RefreshCw,
  Sparkles
} from 'lucide-react'
import { cn } from '@/lib/utils'

// Agent configuration
const AGENT_ID = "697d7679066158e77fde51d7"

// TypeScript interfaces based on actual_test_response from schema
interface FollowUpSuggestion {
  text: string
}

interface AgentResult {
  answer: string
  sources_used: any[]
  confidence: number
  follow_up_suggestions: string[]
}

interface AgentResponse {
  status: "success" | "error"
  result: AgentResult
  metadata: {
    agent_name: string
    timestamp: string
  }
}

interface Message {
  id: string
  type: 'user' | 'agent'
  content: string
  timestamp: string
  sources?: any[]
  confidence?: number
  follow_up_suggestions?: string[]
}

// Typing indicator component
function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 px-4 py-2">
      <div className="flex gap-1">
        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
      </div>
      <span className="text-sm text-gray-500 ml-2">Support agent is typing...</span>
    </div>
  )
}

// Chat message component
function ChatMessage({ message, onCopy, onFeedback }: {
  message: Message
  onCopy: (text: string) => void
  onFeedback: (messageId: string, isPositive: boolean) => void
}) {
  const isUser = message.type === 'user'

  return (
    <div className={cn("flex gap-3 mb-4", isUser ? "flex-row-reverse" : "flex-row")}>
      {/* Avatar */}
      <div className={cn(
        "flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center",
        isUser ? "bg-blue-600" : "bg-gray-200"
      )}>
        {isUser ? (
          <UserIcon className="w-5 h-5 text-white" />
        ) : (
          <Bot className="w-5 h-5 text-gray-700" />
        )}
      </div>

      {/* Message content */}
      <div className={cn("flex-1 max-w-[80%]", isUser ? "items-end" : "items-start")}>
        <div className={cn(
          "rounded-lg px-4 py-3 break-words",
          isUser
            ? "bg-blue-600 text-white"
            : "bg-gray-100 text-gray-900"
        )}>
          <p className="whitespace-pre-wrap">{message.content}</p>

          {/* Confidence indicator for agent messages */}
          {!isUser && message.confidence !== undefined && (
            <div className="mt-2 flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
                Confidence: {Math.round(message.confidence * 100)}%
              </Badge>
            </div>
          )}
        </div>

        {/* Timestamp */}
        <p className={cn(
          "text-xs text-gray-500 mt-1 px-1",
          isUser ? "text-right" : "text-left"
        )}>
          {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </p>

        {/* Action buttons for agent messages */}
        {!isUser && (
          <div className="flex items-center gap-2 mt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onCopy(message.content)}
              className="h-7 text-xs"
            >
              <Copy className="w-3 h-3 mr-1" />
              Copy
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onFeedback(message.id, true)}
              className="h-7 text-xs"
            >
              <ThumbsUp className="w-3 h-3" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onFeedback(message.id, false)}
              className="h-7 text-xs"
            >
              <ThumbsDown className="w-3 h-3" />
            </Button>
          </div>
        )}

        {/* Follow-up suggestions */}
        {!isUser && message.follow_up_suggestions && message.follow_up_suggestions.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-gray-600 font-medium">Suggested follow-ups:</p>
            <div className="flex flex-wrap gap-2">
              {message.follow_up_suggestions.map((suggestion, idx) => (
                <Badge
                  key={idx}
                  variant="outline"
                  className="cursor-pointer hover:bg-gray-100 text-xs py-1"
                  onClick={() => {
                    const inputElement = document.getElementById('chat-input') as HTMLInputElement
                    if (inputElement) {
                      inputElement.value = suggestion
                      inputElement.focus()
                    }
                  }}
                >
                  {suggestion}
                </Badge>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [sessionId] = useState(`session-${Date.now()}`)
  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isTyping])

  // Welcome message on mount
  useEffect(() => {
    const welcomeMessage: Message = {
      id: 'welcome',
      type: 'agent',
      content: "Hello! I'm your CustomerSync Support Assistant. I'm here to help answer your questions about our products and services. How can I assist you today?",
      timestamp: new Date().toISOString(),
      follow_up_suggestions: [
        "What features does CustomerSync offer?",
        "How do I get started?",
        "Tell me about pricing"
      ]
    }
    setMessages([welcomeMessage])
  }, [])

  const handleSendMessage = async () => {
    const trimmedInput = input.trim()
    if (!trimmedInput) return

    // Create user message
    const userMessage: Message = {
      id: `user-${Date.now()}`,
      type: 'user',
      content: trimmedInput,
      timestamp: new Date().toISOString(),
    }

    // Add user message to chat
    setMessages(prev => [...prev, userMessage])
    setInput('')
    setIsTyping(true)

    try {
      // Call the agent
      const result = await callAIAgent(trimmedInput, AGENT_ID, { session_id: sessionId })

      setIsTyping(false)

      if (result.success && result.response) {
        const agentData = result.response as NormalizedAgentResponse

        // Extract fields from response.result (based on actual_test_response schema)
        const answer = agentData.result?.answer || agentData.message || 'I apologize, but I was unable to generate a response.'
        const sources = agentData.result?.sources_used || []
        const confidence = agentData.result?.confidence || 0
        const followUps = agentData.result?.follow_up_suggestions || []

        const agentMessage: Message = {
          id: `agent-${Date.now()}`,
          type: 'agent',
          content: answer,
          timestamp: agentData.metadata?.timestamp || new Date().toISOString(),
          sources: sources,
          confidence: confidence,
          follow_up_suggestions: followUps
        }

        setMessages(prev => [...prev, agentMessage])
      } else {
        // Error handling
        const errorMessage: Message = {
          id: `agent-${Date.now()}`,
          type: 'agent',
          content: result.error || 'I apologize, but I encountered an error. Please try again.',
          timestamp: new Date().toISOString(),
        }
        setMessages(prev => [...prev, errorMessage])
      }
    } catch (error) {
      setIsTyping(false)
      const errorMessage: Message = {
        id: `agent-${Date.now()}`,
        type: 'agent',
        content: 'I apologize, but I encountered a network error. Please check your connection and try again.',
        timestamp: new Date().toISOString(),
      }
      setMessages(prev => [...prev, errorMessage])
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text)
  }

  const handleFeedback = (messageId: string, isPositive: boolean) => {
    console.log(`Feedback for ${messageId}: ${isPositive ? 'positive' : 'negative'}`)
  }

  const handleNewConversation = () => {
    setMessages([])
    setInput('')
    // Re-add welcome message
    const welcomeMessage: Message = {
      id: 'welcome-new',
      type: 'agent',
      content: "Hello! I'm your CustomerSync Support Assistant. I'm here to help answer your questions about our products and services. How can I assist you today?",
      timestamp: new Date().toISOString(),
      follow_up_suggestions: [
        "What features does CustomerSync offer?",
        "How do I get started?",
        "Tell me about pricing"
      ]
    }
    setMessages([welcomeMessage])
  }

  const handleSuggestionClick = (suggestion: string) => {
    setInput(suggestion)
    document.getElementById('chat-input')?.focus()
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-gray-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-4xl h-[90vh] flex flex-col shadow-2xl">
        {/* Header */}
        <CardHeader className="border-b bg-white pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center">
                <MessageSquare className="w-6 h-6 text-white" />
              </div>
              <div>
                <CardTitle className="text-xl font-semibold text-gray-900">
                  Support Assistant
                </CardTitle>
                <p className="text-sm text-gray-500">CustomerSync Support</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleNewConversation}
                className="text-gray-600"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                New Chat
              </Button>
              <Button variant="ghost" size="icon">
                <Minus className="w-5 h-5 text-gray-600" />
              </Button>
              <Button variant="ghost" size="icon">
                <X className="w-5 h-5 text-gray-600" />
              </Button>
            </div>
          </div>
        </CardHeader>

        {/* Messages area */}
        <CardContent className="flex-1 overflow-hidden p-0">
          <ScrollArea className="h-full px-6 py-4" ref={scrollAreaRef}>
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center py-12">
                <Sparkles className="w-16 h-16 text-blue-600 mb-4" />
                <h2 className="text-2xl font-semibold text-gray-900 mb-2">
                  Welcome to CustomerSync Support
                </h2>
                <p className="text-gray-600 mb-6 max-w-md">
                  Get instant answers to your questions about our products, features, and services.
                </p>
                <div className="flex flex-wrap gap-2 justify-center max-w-lg">
                  <Badge
                    variant="outline"
                    className="cursor-pointer hover:bg-blue-50 text-sm py-2 px-4"
                    onClick={() => handleSuggestionClick("What is CustomerSync?")}
                  >
                    What is CustomerSync?
                  </Badge>
                  <Badge
                    variant="outline"
                    className="cursor-pointer hover:bg-blue-50 text-sm py-2 px-4"
                    onClick={() => handleSuggestionClick("How do I get started?")}
                  >
                    How do I get started?
                  </Badge>
                  <Badge
                    variant="outline"
                    className="cursor-pointer hover:bg-blue-50 text-sm py-2 px-4"
                    onClick={() => handleSuggestionClick("Tell me about pricing")}
                  >
                    Tell me about pricing
                  </Badge>
                </div>
              </div>
            )}

            {messages.map((message) => (
              <ChatMessage
                key={message.id}
                message={message}
                onCopy={handleCopy}
                onFeedback={handleFeedback}
              />
            ))}

            {isTyping && <TypingIndicator />}

            <div ref={messagesEndRef} />
          </ScrollArea>
        </CardContent>

        <Separator />

        {/* Input area */}
        <div className="p-4 bg-white">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Input
                id="chat-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Type your question..."
                className="resize-none min-h-[44px] max-h-[120px]"
                maxLength={500}
                disabled={isTyping}
              />
              <p className="text-xs text-gray-500 mt-1">
                {input.length}/500 characters • Press Enter to send, Shift+Enter for new line
              </p>
            </div>
            <Button
              onClick={handleSendMessage}
              disabled={!input.trim() || isTyping}
              className="h-11 px-6 bg-blue-600 hover:bg-blue-700"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Footer info */}
        <div className="px-4 py-2 bg-gray-50 border-t">
          <p className="text-xs text-gray-500 text-center">
            Powered by AI • {messages.filter(m => m.type === 'user').length} messages in this conversation
          </p>
        </div>
      </Card>
    </div>
  )
}
