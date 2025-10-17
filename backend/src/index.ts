import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';
import AsyncProcessManager from './services/AsyncProcessManager.js';
import { MessageData, ProcessStartData } from './interfaces/interfaces.js';

// Initialize Express app
const app = express();
const httpServer = createServer(app);

// Environment variables
const PORT = process.env.PORT || 3000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000';

// CORS configuration for Express
app.use(cors({
  origin: [CLIENT_URL, 'http://localhost:5173', 'http://localhost:5174', 'http://localhost:3000'],
  credentials: true,
}));

// Express middleware
app.use(express.json());

// Initialize Socket.IO server with CORS
const io = new Server(httpServer, {
  cors: {
    origin: [CLIENT_URL, 'http://localhost:5173', 'http://localhost:5174', 'http://localhost:3000'],
    methods: ['GET', 'POST'],
    credentials: true,
  },
  // connectTimeout: 60000,
  // pingTimeout: 60000,
});

// Redis setup for multi-server Socket.IO support
const initializeRedisAdapter = async () => {
  try {
    const REDIS_URL = 'redis://localhost:6379';
    
    // Create Redis clients for pub/sub
    const pubClient = createClient({ url: REDIS_URL });
    const subClient = pubClient.duplicate();

    // Connect to Redis
    await Promise.all([pubClient.connect(), subClient.connect()]);
    
    // Set up Redis adapter
    io.adapter(createAdapter(pubClient, subClient));
    
    console.log('✅ Redis adapter initialized successfully');
    console.log(`📡 Connected to Redis at: ${REDIS_URL}`);
  } catch (error) {
    console.warn('⚠️ Redis connection failed, using in-memory adapter:', error);
    console.log('💡 To enable Redis: Install Redis server or set REDIS_URL environment variable');
  }
};

// Initialize Redis adapter (non-blocking)
initializeRedisAdapter();

// Initialize Async Process Manager
const processManager = new AsyncProcessManager(io);

// Socket.IO middleware for authentication and logging
io.use((socket, next) => {
  const username = socket.handshake.auth.username;
  
  console.log(`🔌 Connection attempt from ${socket.handshake.address} with username: ${username}`);
  
  // Simple authentication - you can implement JWT validation here
  if (!username || username.trim().length === 0) {
    const error = new Error('Username is required');
    (error as any).data = { content: 'Please provide a valid username' };
    return next(error);
  }
  
  // Attach user data to socket
  socket.data.username = username.trim();
  socket.data.userId = socket.id;
  socket.data.rooms = new Set<string>();
  
  next();
});

// Connection event handler
io.on('connection', (socket) => {
  const username = socket.data.username;
  console.log(`User ${username} connected with ID: ${socket.id}`);

  // Send welcome message
  socket.emit('notification', {
    type: 'success',
    message: `Welcome ${username}! You are connected to the server.`
    //TODO: Return if has any process running in any room
  });

  // Handle joining a room
  socket.on('joinRoom', (roomName: string) => {
    if (!roomName || roomName.trim().length === 0) {
      socket.emit('error', 'Room name is required');
      return;
    }

    const trimmedRoom = roomName.trim();
    
    // Leave current rooms first
    socket.data.rooms.forEach((room: string) => {
      socket.leave(room);
      socket.to(room).emit('userLeft', {
        room,
        username,
        userId: socket.id
      });
    });
    socket.data.rooms.clear();

    // Join the new room
    socket.join(trimmedRoom);
    socket.data.rooms.add(trimmedRoom);

    console.log(`User ${username} joined room: ${trimmedRoom}`);

    // Notify room about new user
    socket.to(trimmedRoom).emit('userJoined', {
      room: trimmedRoom,
      username,
      userId: socket.id
    });

    // Send confirmation to user
    socket.emit('notification', {
      type: 'info',
      message: `You joined room: ${trimmedRoom}`,
      room: trimmedRoom
    });
  });

  // Handle leaving a room
  socket.on('leaveRoom', (roomName: string) => {
    const trimmedRoom = roomName.trim();
    
    if (socket.data.rooms.has(trimmedRoom)) {
      socket.leave(trimmedRoom);
      socket.data.rooms.delete(trimmedRoom);

      console.log(`User ${username} left room: ${trimmedRoom}`);

      // Notify room about user leaving
      socket.to(trimmedRoom).emit('userLeft', {
        room: trimmedRoom,
        username,
        userId: socket.id
      });

      socket.emit('notification', {
        type: 'info',
        message: `You left room: ${trimmedRoom}`
      });
    }
  });

  // Handle sending messages
  socket.on('sendMessage', (data: MessageData) => {
    if (!data.message || !data.room) {
      socket.emit('error', 'Message and room are required');
      return;
    }

    const messageData: MessageData = {
      room: data.room,
      message: data.message,
      username,
      timestamp: new Date()
    };

    // Send message to room (including sender)
    io.to(data.room).emit('message', messageData);
    
    console.log(`Message from ${username} in ${data.room}: ${data.message}`);
  });

  // Handle process management
  socket.on('startProcess', async (data: ProcessStartData) => {
    try {
      // Validate required fields
      if (!data.roomName || !data.processName) {
        socket.emit('error', 'Room name and process name are required');
        return;
      }

      console.log(`Starting process requested by ${username} in room "${data.roomName}":`, data);
      
      // Attempt to start process in the specified room
      await processManager.startProcess(data, socket.id);
      
      // Send success notification
      socket.emit('notification', {
        type: 'success',
        message: `Process "${data.processName}" started successfully in room "${data.roomName}"`,
        room: data.roomName
      });
      
    } catch (error) {
      console.error('Error starting process:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to start process';
      socket.emit('error', errorMessage);
    }
  });

  // Handle disconnection
  socket.on('disconnect', (reason) => {
    console.log(`User ${username} disconnected: ${reason}`);

    // Notify all rooms about user leaving
    socket.data.rooms.forEach((room: string) => {
      socket.to(room).emit('userLeft', {
        room,
        username,
        userId: socket.id
      });
    });
  });

  // Handle connection errors
  socket.on('error', (error) => {
    console.error(`Socket error for user ${username}:`, error);
  });
});

// Global error handling for Socket.IO
io.engine.on('connection_error', (err) => {
  console.log('🚨 Connection error:', err.req);
  console.log('Error code:', err.code);
  console.log('Error message:', err.message);
  console.log('Error context:', err.context);
});

// Health check endpoint with server info
app.get('/', (req, res) => {
  res.json({
    status: 'healthy',
    server: PORT === 3000 ? 'SERVER-1' : 'SERVER-2',
    port: PORT,
    clientUrl: CLIENT_URL,
    timestamp: new Date().toISOString(),
    redis: 'Check /debug/redis for Redis status',
    processes: processManager.getActiveProcesses().length
  });
});

// Redis status endpoint
app.get('/debug/redis', (req, res) => {
  const adapterName = io.sockets.adapter.constructor.name;
  res.json({
    adapterType: adapterName,
    isRedisAdapter: adapterName === 'RedisAdapter',
    serverInstance: PORT === 3000 ? 'SERVER-1' : 'SERVER-2',
    port: PORT
  });
});

// Get active processes
app.get('/processes', (req, res) => {
  try {
    const processes = processManager.getActiveProcesses();
    res.json(processes);
  } catch (error) {
    console.error('Error getting processes:', error);
    res.status(500).json({ error: 'Failed to get processes' });
  }
});

// Get specific process
app.get('/processes/:id', (req, res) => {
  try {
    const process = processManager.getProcess(req.params.id);
    if (!process) {
      return res.status(404).json({ error: 'Process not found' });
    }
    res.json(process);
  } catch (error) {
    console.error('Error getting process:', error);
    res.status(500).json({ error: 'Failed to get process' });
  }
});

app.get('/processes/:id/room', (req, res) => {
  try {
    const processes = processManager.getProcessByRoom(req.params.id);
    if (!processes) {
      return res.status(404).json({ error: 'Processes Room not found' });
    }
    res.json(processes);
  } catch (error) {
    console.error('Error getting process:', error);
    res.status(500).json({ error: 'Failed to get process' });
  }
});

// Debug: Get all active rooms
app.get('/debug/rooms', async (req, res) => {
  try {
    const rooms = Array.from(io.sockets.adapter.rooms.keys());
    const roomDetails: { [key: string]: number } = {};
    
    // Get user count for each room
    for (const room of rooms) {
      const sockets = await io.in(room).fetchSockets();
      roomDetails[room] = sockets.length;
    }
    
    res.json({
      totalRooms: rooms.length,
      rooms: roomDetails,
      processRooms: rooms.filter(room => room.startsWith('process_'))
    });
  } catch (error) {
    console.error('Error getting rooms:', error);
    res.status(500).json({ error: 'Failed to get rooms' });
  }
});

// Start the server
httpServer.listen(PORT, () => {
  console.log(`WebSocket Server is running on http://localhost:${PORT}`);
  console.log(`Socket.IO server is ready for connections`);
  console.log(`CORS enabled for: ${CLIENT_URL}`);
  console.log(`Server Instance: ${PORT === 3000 ? 'SERVER-1' : 'SERVER-2'}`);
  console.log(`======================================`);
});