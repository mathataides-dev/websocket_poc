import { Server } from 'socket.io';
import { ProcessData, ProcessStartData } from '../interfaces/interfaces.js';

class AsyncProcessManager {
  private readonly io: Server;
  private readonly activeProcesses: Map<string, ProcessData> = new Map();

  constructor(io: Server) {
    this.io = io;
  }

  /**
   * Start a new async process simulation in a specific room
   */
  async startProcess(processData: ProcessStartData, userId: string): Promise<void> {
    const roomId = processData.roomName;  // Use provided room name directly
    
    // Check if room already has a running process
    const existingProcess = this.getProcessByRoom(roomId);
    if (existingProcess && (existingProcess.status === 'starting' || existingProcess.status === 'running')) {
      throw new Error(`Room "${roomId}" already has a running process: "${existingProcess.name}"`);
    }
      
      const process: ProcessData = {
        id: processData.processId,
        name: processData.processName,
        status: 'starting',
        progress: 0,
        message: 'Initializing process...',
        startTime: new Date(),
        roomId
      };

      this.activeProcesses.set(processData.processId, process);

      console.log(`🚀 Starting async process: ${process.name} (ID: ${process.id}) in room: ${roomId}`);

      // User must join the room to monitor the process
      const socket = this.findSocketById(userId);
      if (socket) {
        socket.join(roomId);
        console.log(`📡 Socket ${userId} joined process room: ${roomId}`);
      }

      // Emit initial process creation
      this.io.to(roomId).emit('processUpdate', process);

    // Start the simulation
    this.simulateAsyncProcess(process, processData.estimatedDuration);
  }

  /**
   * Simulate an async process with progress updates
   */
  private simulateAsyncProcess(process: ProcessData, estimatedDuration: number): void {
    const updateInterval = Math.max(100, estimatedDuration / 20); // Update 20 times during the process
    const steps = Math.floor(estimatedDuration / updateInterval);
    let currentStep = 0;

    // Update status to running
    process.status = 'running';
    process.message = 'Process is running...';
    this.io.to(process.roomId).emit('processUpdate', process);

    const progressInterval = setInterval(() => {
      currentStep++;
      const progress = Math.min(100, (currentStep / steps) * 100);
      
      // Update process data
      process.progress = Math.round(progress);
      process.message = this.getProgressMessage(process.progress);

      console.log(`⚙️ Process ${process.id} progress: ${process.progress}%`);

      // Emit progress update
      this.io.to(process.roomId).emit('processUpdate', process);

      // Check if process is complete
      if (progress >= 100) {
        clearInterval(progressInterval);
        this.completeProcess(process.id);
      }
    }, updateInterval);
  }

  /**
   * Complete a process successfully
   */
  private completeProcess(processId: string): void {
    const process = this.activeProcesses.get(processId);
    if (!process) return;

    // Update process status
    process.status = 'completed';
    process.progress = 100;
    process.message = 'Process completed successfully!';
    process.endTime = new Date();

    console.log(`✅ Process ${processId} completed successfully`);

    // Notify clients of completion
    this.io.to(process.roomId).emit('processCompleted', process);

    // Schedule cleanup after a delay to let clients handle the completion
    setTimeout(() => {
      this.cleanupProcess(processId);
    }, 5000); // 5 seconds delay
  }

  /**
   * Clean up process resources
   */
  private cleanupProcess(processId: string): void {
    const process = this.activeProcesses.get(processId);
    if (!process) return;

    // Remove all clients from process room
    this.io.to(process.roomId).emit('notification', {
      type: 'info',
      message: `Process ${process.name} room is being closed.`,
      room: process.roomId
    });

    // Make all sockets in the room leave it
    this.io.in(process.roomId).socketsLeave(process.roomId);

    // Explicitly delete the room from Socket.IO's adapter
    // (Socket.IO will garbage collect empty rooms automatically, but this is immediate)
    this.io.sockets.adapter.delAll(process.roomId);

    // Remove from active processes
    this.activeProcesses.delete(processId);

    console.log(`🧹 Cleaned up process ${processId} and deleted room ${process.roomId}`);
    
    // Debug: Verify room is actually deleted
    const roomExists = this.io.sockets.adapter.rooms.has(process.roomId);
    console.log(`🔍 Room ${process.roomId} still exists: ${roomExists}`); // Should be false
  }

  /**
   * Get a descriptive message based on progress
   */
  private getProgressMessage(progress: number): string {
    if (progress < 10) return 'Initializing...';
    if (progress < 25) return 'Loading resources...';
    if (progress < 50) return 'Processing data...';
    if (progress < 75) return 'Finalizing operations...';
    if (progress < 95) return 'Almost complete...';
    return 'Finishing up...';
  }

  /**
   * Find a socket by its ID
   */
  private findSocketById(socketId: string) {
    return this.io.sockets.sockets.get(socketId);
  }

  /**
   * Get all active processes
   */
  getActiveProcesses(): ProcessData[] {
    return Array.from(this.activeProcesses.values());
  }

  /**
   * Get a specific process by ID
   */
  getProcess(processId: string): ProcessData | undefined {
    return this.activeProcesses.get(processId);
  }

  /**
   * Get process running in a specific room
   */
  getProcessByRoom(roomId: string): ProcessData | undefined {
    for (const process of this.activeProcesses.values()) {
      if (process.roomId === roomId) {
        return process;
      }
    }
    return undefined;
  }
}

export default AsyncProcessManager;