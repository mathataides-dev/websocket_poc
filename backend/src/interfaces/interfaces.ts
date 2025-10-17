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

export interface MessageData {
  room: string;
  message: string;
  username: string;
  timestamp: Date;
}