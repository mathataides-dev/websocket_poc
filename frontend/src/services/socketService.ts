import { io, Socket } from 'socket.io-client';
import type { 
  ServerToClientEvents, 
  ClientToServerEvents,
  ConnectionState,
  ProcessStartData,
  ProcessData,
  RoomValidationData
} from '../types/socket.types';

class SocketService {
  private socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;
  private readonly serverUrl = import.meta.env.VITE_SOCKET_SERVER_URL || 'http://localhost:3000';
  public connectionState: ConnectionState = {
    isConnected: false,
    username: null,
    currentRoom: null,
    error: null
  };

  // Event listeners storage
  private eventListeners: { [key: string]: ((...args: unknown[]) => void)[] } = {};

  /**
   * Connect to the WebSocket server and validate existing processes
   */
  async connect(username: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.socket?.connected) {
        resolve();
        return;
      }

      // Create new socket connection
      this.socket = io(this.serverUrl, {
        auth: {
          username: username.trim()
        },
        autoConnect: true,
        timeout: 20000,
      });

      // Handle successful connection
      this.socket.on('connect', async () => {
        console.log('✅ Connected to server');
        this.connectionState.isConnected = true;
        this.connectionState.username = username;
        this.connectionState.error = null;
        this.emit('connect');
        resolve();
      });

      // Handle connection errors
      this.socket.on('connect_error', (error) => {
        console.error('❌ Connection failed:', error);
        this.connectionState.error = error.message;
        this.emit('connect_error', error);
        reject(error);
      });

      // Handle disconnection
      this.socket.on('disconnect', (reason) => {
        console.log('❌ Disconnected from server:', reason);
        this.connectionState.isConnected = false;
        this.connectionState.currentRoom = null;
        this.emit('disconnect', reason);
      });

      // Set up event forwarding
      this.setupEventForwarding();
    });
  }

  /**
   * Check if there are any active processes on the server
   */
  async validateExistingProcesses(): Promise<ProcessData[]> {
    try {
      const response = await fetch(`${this.serverUrl}/processes`);
      if (!response.ok) {
        throw new Error('Failed to fetch processes');
      }
      return await response.json();
    } catch (error) {
      console.error('Error validating existing processes:', error);
      return [];
    }
  }

  /**
   * Check if a specific room has an active process
   */
  async checkRoomProcess(roomName: string): Promise<RoomValidationData> {
    try {
      const processes = await this.validateExistingProcesses();
      const roomProcess = processes.find(p => 
        p.roomId === roomName && 
        (p.status === 'starting' || p.status === 'running')
      );

      return {
        roomName,
        hasActiveProcess: !!roomProcess,
        process: roomProcess
      };
    } catch (error) {
      console.error('Error checking room process:', error);
      return {
        roomName,
        hasActiveProcess: false
      };
    }
  }

  /**
   * Join a room and validate if it has active processes
   */
  async joinRoomAndValidate(roomName: string): Promise<RoomValidationData> {
    if (!this.socket) {
      throw new Error('Not connected to server');
    }

    // First check if room has active process
    const roomValidation = await this.checkRoomProcess(roomName);

    // Join the room
    this.socket.emit('joinRoom', roomName);
    this.connectionState.currentRoom = roomName;

    return roomValidation;
  }

  /**
   * Set up event forwarding from socket to internal listeners
   */
  private setupEventForwarding(): void {
    if (!this.socket) return;

    // Forward all Socket.IO events to internal event system
    const events = [
      'notification', 'error', 'processUpdate', 'processCompleted', 'processFailed',
      'userJoined', 'userLeft', 'roomUsers', 'message'
    ];

    events.forEach(event => {
      this.socket!.on(event as keyof ServerToClientEvents, (...args: unknown[]) => {
        this.emit(event, ...args);
      });
    });
  }

  /**
   * Disconnect from the WebSocket server
   */
  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.connectionState.isConnected = false;
      this.connectionState.username = null;
      this.connectionState.currentRoom = null;
      this.connectionState.error = null;
    }
  }

  /**
   * Start a new async process
   */
  startProcess(roomName: string, processName: string, estimatedDuration: number = 10000): void {
    if (!this.socket) {
      throw new Error('Not connected to server');
    }

    const processId = `proc_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    
    const processData: ProcessStartData = {
      processId,
      processName,
      estimatedDuration,
      roomName
    };

    this.socket.emit('startProcess', processData);
  }

  /**
   * Stop a running process
   */
  stopProcess(processId: string): void {
    if (!this.socket) {
      throw new Error('Not connected to server');
    }
    this.socket.emit('stopProcess', processId);
  }

  /**
   * Join a room
   */
  async joinRoom(roomName: string): Promise<void> {
    if (!this.socket) {
      throw new Error('Not connected to server');
    }

    this.socket.emit('joinRoom', roomName);
    this.connectionState.currentRoom = roomName;
  }

  /**
   * Leave a room
   */
  async leaveRoom(roomName: string): Promise<void> {
    if (!this.socket) {
      throw new Error('Not connected to server');
    }

    this.socket.emit('leaveRoom', roomName);
    if (this.connectionState.currentRoom === roomName) {
      this.connectionState.currentRoom = null;
    }
  }

  /**
   * Send a message to a room
   */
  sendMessage(room: string, message: string): void {
    if (!this.socket) {
      throw new Error('Not connected to server');
    }

    this.socket.emit('sendMessage', {
      room,
      message,
      username: this.connectionState.username || 'Unknown',
      timestamp: new Date()
    });
  }

  /**
   * Add an event listener
   */
  on(event: string, callback: (...args: unknown[]) => void): void {
    if (!this.eventListeners[event]) {
      this.eventListeners[event] = [];
    }
    this.eventListeners[event].push(callback);
  }

  /**
   * Remove an event listener
   */
  off(event: string, callback: (...args: unknown[]) => void): void {
    if (this.eventListeners[event]) {
      this.eventListeners[event] = this.eventListeners[event].filter(cb => cb !== callback);
    }
  }

  /**
   * Emit an event to internal listeners
   */
  private emit(event: string, ...args: unknown[]): void {
    if (this.eventListeners[event]) {
      this.eventListeners[event].forEach(callback => callback(...args));
    }
  }

  /**
   * Get current connection state
   */
  getConnectionState(): ConnectionState {
    return { ...this.connectionState };
  }

  /**
   * Check if connected
   */
  get isConnected(): boolean {
    return this.connectionState.isConnected;
  }

  /**
   * Get current room
   */
  get currentRoom(): string | null {
    return this.connectionState.currentRoom;
  }

  /**
   * Get username
   */
  get username(): string | null {
    return this.connectionState.username;
  }
}

// Export singleton instance
export const socketService = new SocketService();
export default socketService;