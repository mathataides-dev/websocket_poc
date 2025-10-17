import { useState, useEffect, useCallback } from 'react';
import socketService from '../services/socketService';
import type { 
  ProcessData, 
  NotificationData, 
  ConnectionState,
  RoomValidationData
} from '../types/socket.types';

export interface UseSocketReturn {
  // Connection state
  isConnected: boolean;
  connectionState: ConnectionState;
  
  // Process state
  currentProcess: ProcessData | null;
  
  // Notifications
  notifications: NotificationData[];
  
  // Actions
  connect: (username: string) => Promise<void>;
  disconnect: () => void;
  validateAndJoinRoom: (roomName: string) => Promise<RoomValidationData>;
  startProcess: (roomName: string, processName: string, duration?: number) => void;
  leaveCurrentRoom: () => void;
  clearNotifications: () => void;
}

export const useSocket = (): UseSocketReturn => {
  // Connection and room state
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    socketService.getConnectionState()
  );
  
  // Current process state (only one process at a time)
  const [currentProcess, setCurrentProcess] = useState<ProcessData | null>(null);
  const [notifications, setNotifications] = useState<NotificationData[]>([]);
  
  // Event handlers
  const handleConnect = useCallback(() => {
    setIsConnected(true);
    setConnectionState(socketService.getConnectionState());
    console.log('✅ Socket connected in hook');
  }, []);

  const handleDisconnect = useCallback(() => {
    setIsConnected(false);
    setConnectionState(socketService.getConnectionState());
    setCurrentProcess(null); // Clear process on disconnect
    console.log('❌ Socket disconnected in hook');
  }, []);

  const handleConnectionError = useCallback((...args: unknown[]) => {
    const error = args[0] as Error;
    setConnectionState(socketService.getConnectionState());
    console.error('❌ Connection error in hook:', error);
  }, []);

  const handleProcessUpdate = useCallback((...args: unknown[]) => {
    const data = args[0] as ProcessData;
    console.log('⚙️ Process update received:', data);
    
    // Only update if this process belongs to our current room
    if (connectionState.currentRoom === data.roomId) {
      setCurrentProcess(data);
    }
  }, [connectionState.currentRoom]);

  const handleProcessCompleted = useCallback((...args: unknown[]) => {
    const data = args[0] as ProcessData;
    console.log('✅ Process completed:', data);
    
    // Update the process
    if (connectionState.currentRoom === data.roomId) {
      setCurrentProcess(data);
      
      // Add completion notification
      setNotifications(prev => [...prev, {
        type: 'success',
        message: `Process "${data.name}" completed successfully!`,
        room: data.roomId
      }]);

      // Show alert and disconnect from room after 3 seconds
      setTimeout(() => {
        alert(`Process "${data.name}" has completed successfully!`);
        
        // Leave the room
        socketService.leaveRoom(data.roomId).catch(console.error);
        setCurrentProcess(null);
        setConnectionState(prev => ({ ...prev, currentRoom: null }));
      }, 1000); // Small delay to ensure UI updates
    }
  }, [connectionState.currentRoom]);

  const handleProcessFailed = useCallback((...args: unknown[]) => {
    const data = args[0] as ProcessData;
    console.log('❌ Process failed:', data);
    
    if (connectionState.currentRoom === data.roomId) {
      setCurrentProcess(data);
      
      // Add failure notification
      setNotifications(prev => [...prev, {
        type: 'error',
        message: `Process "${data.name}" failed!`,
        room: data.roomId
      }]);

      // Show alert and disconnect from room
      setTimeout(() => {
        alert(`Process "${data.name}" has failed!`);
        
        // Leave the room
        socketService.leaveRoom(data.roomId).catch(console.error);
        setCurrentProcess(null);
        setConnectionState(prev => ({ ...prev, currentRoom: null }));
      }, 1000);
    }
  }, [connectionState.currentRoom]);

  const handleNotification = useCallback((...args: unknown[]) => {
    const data = args[0] as NotificationData;
    console.log('📢 Notification received:', data);
    
    setNotifications(prev => [...prev.slice(-9), data]); // Keep last 10 notifications
    
    // Update current room if notification indicates room join
    if (data.message.includes('You joined room:')) {
      const roomRegex = /room: (.+)/;
      const roomMatch = roomRegex.exec(data.message);
      if (roomMatch) {
        setConnectionState(prev => ({
          ...prev,
          currentRoom: roomMatch[1]
        }));
      }
    }
  }, []);

  const handleError = useCallback((...args: unknown[]) => {
    const error = args[0] as string;
    console.error('🚨 Socket error:', error);
    
    setNotifications(prev => [...prev, {
      type: 'error',
      message: error
    }]);
  }, []);

  // Set up event listeners
  useEffect(() => {
    // Connection events
    socketService.on('connect', handleConnect);
    socketService.on('disconnect', handleDisconnect);
    socketService.on('connect_error', handleConnectionError);
    
    // Process events
    socketService.on('processUpdate', handleProcessUpdate);
    socketService.on('processCompleted', handleProcessCompleted);
    socketService.on('processFailed', handleProcessFailed);
    
    // System events
    socketService.on('notification', handleNotification);
    socketService.on('error', handleError);

    // Initial state sync
    setIsConnected(socketService.isConnected);
    setConnectionState(socketService.getConnectionState());

    // Cleanup function
    return () => {
      socketService.off('connect', handleConnect);
      socketService.off('disconnect', handleDisconnect);
      socketService.off('connect_error', handleConnectionError);
      socketService.off('processUpdate', handleProcessUpdate);
      socketService.off('processCompleted', handleProcessCompleted);
      socketService.off('processFailed', handleProcessFailed);
      socketService.off('notification', handleNotification);
      socketService.off('error', handleError);
    };
  }, [
    handleConnect, 
    handleDisconnect, 
    handleConnectionError,
    handleProcessUpdate, 
    handleProcessCompleted, 
    handleProcessFailed,
    handleNotification, 
    handleError
  ]);

  // Action functions
  const connect = useCallback(async (username: string): Promise<void> => {
    try {
      await socketService.connect(username);
    } catch (error) {
      console.error('Failed to connect:', error);
      throw error;
    }
  }, []);

  const disconnect = useCallback(() => {
    socketService.disconnect();
    setCurrentProcess(null);
  }, []);

  const validateAndJoinRoom = useCallback(async (roomName: string): Promise<RoomValidationData> => {
    try {
      const roomValidation = await socketService.joinRoomAndValidate(roomName);
      setConnectionState(prev => ({ ...prev, currentRoom: roomName }));
      
      // If room has active process, set it as current
      if (roomValidation.hasActiveProcess && roomValidation.process) {
        setCurrentProcess(roomValidation.process);
      } else {
        setCurrentProcess(null);
      }
      
      return roomValidation;
    } catch (error) {
      console.error('Failed to validate and join room:', error);
      throw error;
    }
  }, []);

  const startProcess = useCallback((roomName: string, processName: string, duration = 10000) => {
    try {
      socketService.startProcess(roomName, processName, duration);
    } catch (error) {
      console.error('Failed to start process:', error);
      throw error;
    }
  }, []);

  const leaveCurrentRoom = useCallback(() => {
    const currentRoom = connectionState.currentRoom;
    if (currentRoom) {
      socketService.leaveRoom(currentRoom).catch(console.error);
      setConnectionState(prev => ({ ...prev, currentRoom: null }));
      setCurrentProcess(null);
    }
  }, [connectionState.currentRoom]);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  return {
    // State
    isConnected,
    connectionState,
    currentProcess,
    notifications,
    
    // Actions
    connect,
    disconnect,
    validateAndJoinRoom,
    startProcess,
    leaveCurrentRoom,
    clearNotifications
  };
};