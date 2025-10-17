// Socket.IO Event Types - matching backend interfaces

export interface MessageData {
  room: string;
  message: string;
  username: string;
  timestamp: Date;
}

export interface UserJoinedData {
  room: string;
  username: string;
  userId: string;
}

export interface UserLeftData {
  room: string;
  username: string;
  userId: string;
}

export interface NotificationData {
  type: 'info' | 'warning' | 'error' | 'success';
  message: string;
  room?: string;
}

export interface TypingData {
  room: string;
  username: string;
}

export interface ProcessData {
  id: string;
  name: string;
  status: 'starting' | 'running' | 'completed' | 'failed';
  progress: number;
  message: string;
  startTime: Date;
  endTime?: Date;
  roomId: string;
}

export interface ProcessStartData {
  processId: string;
  processName: string;
  estimatedDuration: number;
  roomName: string;
}

// Server to Client Events
export interface ServerToClientEvents {
  message: (data: MessageData) => void;
  userJoined: (data: UserJoinedData) => void;
  userLeft: (data: UserLeftData) => void;
  roomUsers: (users: string[]) => void;
  notification: (data: NotificationData) => void;
  error: (error: string) => void;
  processUpdate: (data: ProcessData) => void;
  processCompleted: (data: ProcessData) => void;
  processFailed: (data: ProcessData) => void;
}

// Client to Server Events
export interface ClientToServerEvents {
  joinRoom: (roomName: string) => void;
  leaveRoom: (roomName: string) => void;
  sendMessage: (data: MessageData) => void;
  setUsername: (username: string) => void;
  typing: (data: TypingData) => void;
  stopTyping: (data: TypingData) => void;
  startProcess: (data: ProcessStartData) => void;
  stopProcess: (processId: string) => void;
}

export interface ConnectionState {
  isConnected: boolean;
  username: string | null;
  currentRoom: string | null;
  error: string | null;
}

export interface RoomValidationData {
  roomName: string;
  hasActiveProcess: boolean;
  process?: ProcessData;
}

export interface AppState {
  connectionState: ConnectionState;
  currentProcess?: ProcessData;
  roomName?: string;
  isProcessRunning: boolean;
}