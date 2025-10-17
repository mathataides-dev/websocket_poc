import React, { useState } from 'react';
import { useSocket } from '../hooks/useSocket';
import type { RoomValidationData } from '../types/socket.types';
import './ProcessMonitor.css';

interface AppStep {
  step: 'username' | 'room' | 'monitoring';
}

const ProcessMonitor: React.FC = () => {
  // App state management
  const [currentStep, setCurrentStep] = useState<AppStep['step']>('username');
  const [username, setUsername] = useState<string>('');
  const [roomName, setRoomName] = useState<string>('');
  const [processName, setProcessName] = useState<string>('');
  const [processDuration, setProcessDuration] = useState<number>(10);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Socket hook
  const {
    isConnected,
    connectionState,
    currentProcess,
    notifications,
    connect,
    disconnect,
    validateAndJoinRoom,
    startProcess,
    leaveCurrentRoom,
    clearNotifications
  } = useSocket();

  // Step 1: Username and Connection
  const handleConnect = async () => {
    if (!username.trim()) {
      alert('Please enter a username');
      return;
    }

    setIsLoading(true);
    try {
      await connect(username.trim());
      setCurrentStep('room');
    } catch (error) {
      console.error('Connection failed:', error);
      alert('Failed to connect to server. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Room Validation and Joining  
  const handleJoinRoom = async () => {
    if (!roomName.trim()) {
      alert('Please enter a room name');
      return;
    }

    setIsLoading(true);
    try {
      const roomValidation: RoomValidationData = await validateAndJoinRoom(roomName.trim());
      
      if (roomValidation.hasActiveProcess && roomValidation.process) {
        // Room has active process - show it
        console.log('Room has active process:', roomValidation.process);
      }
      
      setCurrentStep('monitoring');
    } catch (error) {
      console.error('Failed to join room:', error);
      alert('Failed to join room. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Step 3: Process Management
  const handleStartProcess = () => {
    if (!connectionState.currentRoom) {
      alert('Not connected to any room');
      return;
    }

    if (!processName.trim()) {
      alert('Please enter a process name');
      return;
    }

    if (currentProcess && (currentProcess.status === 'starting' || currentProcess.status === 'running')) {
      alert('A process is already running in this room. Please wait for it to finish.');
      return;
    }

    try {
      startProcess(connectionState.currentRoom, processName.trim(), processDuration * 1000);
      setProcessName(''); // Clear form
    } catch (error) {
      console.error('Failed to start process:', error);
      alert('Failed to start process');
    }
  };

  // Disconnect and reset to username step
  const handleDisconnect = () => {
    disconnect();
    setCurrentStep('username');
    setUsername('');
    setRoomName('');
    setProcessName('');
    clearNotifications();
  };

  // Leave room and go back to room selection
  const handleLeaveRoom = () => {
    leaveCurrentRoom();
    setCurrentStep('room');
    setRoomName('');
    setProcessName('');
  };

  // Get status color for processes
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'starting': return '#ffa500';
      case 'running': return '#0066cc'; 
      case 'completed': return '#28a745';
      case 'failed': return '#dc3545';
      default: return '#6c757d';
    }
  };

  // Render different steps
  const renderContent = () => {
    switch (currentStep) {
      case 'username':
        return (
          <div className="step-container">
            <div className="step-header">
              <h2>Welcome to WebSocket Process Monitor</h2>
              <p>Enter your name to connect to the server</p>
            </div>
            
            <div className="form-group">
              <label htmlFor="username">Your Name:</label>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your name..."
                disabled={isLoading}
                onKeyDown={(e) => e.key === 'Enter' && handleConnect()}
                autoFocus
              />
              <button 
                onClick={handleConnect}
                disabled={isLoading || !username.trim()}
                className="primary-button"
              >
                {isLoading ? 'Connecting...' : 'Connect'}
              </button>
            </div>

            {connectionState.error && (
              <div className="error-message">{connectionState.error}</div>
            )}
          </div>
        );

      case 'room':
        return (
          <div className="step-container">
            <div className="step-header">
              <h2>Join a Room</h2>
              <p>Enter a room name to join and monitor processes</p>
              <div className="user-info">Connected as: <strong>{connectionState.username}</strong></div>
            </div>
            
            <div className="form-group">
              <label htmlFor="roomName">Room Name:</label>
              <input
                id="roomName"
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="Enter room name..."
                disabled={isLoading}
                onKeyDown={(e) => e.key === 'Enter' && handleJoinRoom()}
                autoFocus
              />
              <button 
                onClick={handleJoinRoom}
                disabled={isLoading || !roomName.trim()}
                className="primary-button"
              >
                {isLoading ? 'Joining...' : 'Join Room'}
              </button>
            </div>

            <div className="step-actions">
              <button onClick={handleDisconnect} className="secondary-button">
                Disconnect
              </button>
            </div>
          </div>
        );

      case 'monitoring':
        return (
          <div className="monitoring-container">
            <div className="monitoring-header">
              <h2>Room: {connectionState.currentRoom}</h2>
              <div className="user-info">Connected as: <strong>{connectionState.username}</strong></div>
              <div className="header-actions">
                <button onClick={handleLeaveRoom} className="secondary-button">
                  Leave Room
                </button>
                <button onClick={handleDisconnect} className="secondary-button">
                  Disconnect
                </button>
              </div>
            </div>

            {/* Current Process Display */}
            {currentProcess ? (
              <div className="current-process-section">
                <h3>Current Process</h3>
                <div className="process-card active">
                  <div className="process-header">
                    <h4>{currentProcess.name}</h4>
                    <span 
                      className="status-badge"
                      style={{ backgroundColor: getStatusColor(currentProcess.status) }}
                    >
                      {currentProcess.status.toUpperCase()}
                    </span>
                  </div>
                  
                  <div className="process-details">
                    <div className="progress-section">
                      <div className="progress-bar">
                        <div 
                          className="progress-fill"
                          style={{ 
                            width: `${currentProcess.progress}%`,
                            backgroundColor: getStatusColor(currentProcess.status)
                          }}
                        />
                      </div>
                      <span className="progress-text">{currentProcess.progress}%</span>
                    </div>
                    
                    <div className="process-info">
                      <p className="process-message">{currentProcess.message}</p>
                      <div className="process-meta">
                        <span>Started: {new Date(currentProcess.startTime).toLocaleTimeString()}</span>
                        {currentProcess.endTime && (
                          <span>Ended: {new Date(currentProcess.endTime).toLocaleTimeString()}</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="no-process-section">
                <h3>No Process Running</h3>
                <p>This room is currently available for new processes.</p>
              </div>
            )}

            {/* Process Creation Form - Only show if no process is running */}
            {!currentProcess || (currentProcess.status === 'completed' || currentProcess.status === 'failed') ? (
              <div className="process-creation-section">
                <h3>Create New Process</h3>
                <div className="process-form">
                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="processName">Process Name:</label>
                      <input
                        id="processName"
                        type="text"
                        value={processName}
                        onChange={(e) => setProcessName(e.target.value)}
                        placeholder="Enter process name..."
                        onKeyDown={(e) => e.key === 'Enter' && handleStartProcess()}
                      />
                    </div>
                    
                    <div className="form-group">
                      <label htmlFor="duration">Duration (seconds):</label>
                      <input
                        id="duration"
                        type="number"
                        min="5"
                        max="300"
                        value={processDuration}
                        onChange={(e) => setProcessDuration(Number(e.target.value))}
                      />
                    </div>
                    
                    <button 
                      onClick={handleStartProcess}
                      disabled={!processName.trim()}
                      className="primary-button"
                    >
                      Start Process
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="process-blocked-section">
                <div className="blocked-message">
                  <h3>🚫 Process Creation Blocked</h3>
                  <p>A process is currently running in this room. Only one process can run per room at a time.</p>
                  <p>Please wait for the current process to finish before starting a new one.</p>
                </div>
              </div>
            )}

            {/* Notifications */}
            {notifications.length > 0 && (
              <div className="notifications-section">
                <div className="notifications-header">
                  <h3>Notifications</h3>
                  <button onClick={clearNotifications} className="clear-button">
                    Clear
                  </button>
                </div>
                
                <div className="notifications-list">
                  {notifications.slice(-5).map((notification, index) => (
                    <div 
                      key={`${notification.type}-${notification.message}-${index}`} 
                      className={`notification notification-${notification.type}`}
                    >
                      <span className="notification-message">{notification.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="process-monitor">
      <header className="header">
        <h1>🔄 WebSocket Process Monitor</h1>
        <div className="connection-status">
          <div className={`status-indicator ${isConnected ? 'connected' : 'disconnected'}`} />
          <span className="status-text">
            {isConnected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
      </header>

      <main className="main-content">
        {renderContent()}
      </main>

      <footer className="footer">
        <div className="footer-content">
          <span>Step {(() => {
            if (currentStep === 'username') return '1';
            if (currentStep === 'room') return '2';
            return '3';
          })()} of 3</span>
          <span>Real-time WebSocket Process Monitoring</span>
        </div>
      </footer>
    </div>
  );
};

export default ProcessMonitor;