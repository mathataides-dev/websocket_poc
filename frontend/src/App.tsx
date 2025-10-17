import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import ProcessMonitor from './components/ProcessMonitor';
import './App.css';

function App() {
  return (
    <Router>
      <div className="App">
        <Routes>
          <Route path="/" element={<ProcessMonitor />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
