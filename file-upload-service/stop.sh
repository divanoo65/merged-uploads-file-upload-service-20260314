#!/bin/bash

# 文件上传服务停止脚本
SERVICE_NAME="file-upload-service"
SERVICE_PORT="3002"
SERVER_HOST="165.154.134.82"
SERVER_USER="root"

echo "🛑 停止Google Gemini文件上传服务..."

ssh ${SERVER_USER}@${SERVER_HOST} << EOF
    echo "🔍 查找服务进程..."
    PID=\$(pgrep -f "node.*server.js.*${SERVICE_PORT}")
    
    if [ -z "\$PID" ]; then
        echo "ℹ️ 服务未运行"
        exit 0
    fi
    
    echo "🛑 停止服务 (PID: \$PID)..."
    kill \$PID
    
    echo "⏳ 等待服务停止..."
    sleep 2
    
    # 检查是否还在运行
    if pgrep -f "node.*server.js.*${SERVICE_PORT}" > /dev/null; then
        echo "⚠️ 强制停止服务..."
        pkill -9 -f "node.*server.js.*${SERVICE_PORT}"
        sleep 1
    fi
    
    if pgrep -f "node.*server.js.*${SERVICE_PORT}" > /dev/null; then
        echo "❌ 服务停止失败！"
        exit 1
    else
        echo "✅ 服务已停止"
    fi
EOF 