#!/bin/bash

echo "Multi-server with redis adapter startup script"
echo "=============================================="
echo ""

# Verificar se o Redis está rodando
echo "Verificando Redis..."
if redis-cli ping > /dev/null 2>&1; then
    echo "Redis está rodando"
else
    echo "Redis não está rodando. Por favor, inicie o Redis:"
fi
echo ""

# Função para kill processes na saída
cleanup() {
    echo ""
    echo "Parando todos os servidores..."
    kill $SERVER1_PID $SERVER2_PID $FRONTEND1_PID $FRONTEND2_PID 2>/dev/null
    exit 0
}

# Trap para cleanup no CTRL+C
trap cleanup SIGINT SIGTERM

echo "Iniciando servidores backend..."

# Iniciar Backend Server 1 (porta 3000)
echo "Server 1: http://localhost:3000"
cd backend && PORT=3000 CLIENT_URL=http://localhost:5173 pnpm run server1 &
SERVER1_PID=$!

# Iniciar Backend Server 2 (porta 3001)
echo "Server 2: http://localhost:3001"
cd backend && PORT=3001 CLIENT_URL=http://localhost:5174 pnpm run server2 &
SERVER2_PID=$!

# Aguardar servidores iniciarem
sleep 3

echo ""
echo "Iniciando frontends..."

# Iniciar Frontend 1 (porta 5173 -> Server 3000)
echo "Frontend 1: http://localhost:5173 -> Server 3000"
cd frontend && VITE_PORT=5173 VITE_SOCKET_SERVER_URL=http://localhost:3000 pnpm run dev:server1 &
FRONTEND1_PID=$!

# Iniciar Frontend 2 (porta 5174 -> Server 3001)
echo "Frontend 2: http://localhost:5174 -> Server 3001"
cd frontend && VITE_PORT=5174 VITE_SOCKET_SERVER_URL=http://localhost:3001 pnpm run dev:server2 &
FRONTEND2_PID=$!

echo ""
echo "Todos os servidores iniciados!"
echo "=============================================="
# Manter script rodando
wait