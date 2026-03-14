#!/bin/bash

# 文件上传服务启动脚本
SERVICE_NAME="file-upload-service"
SERVICE_PORT="3002"
SERVER_HOST="165.154.134.82"
SERVER_USER="root"
REMOTE_DIR="/root/trae/services/${SERVICE_NAME}"

echo "🚀 启动Google Gemini文件上传服务..."

ssh ${SERVER_USER}@${SERVER_HOST} << EOF
    cd ${REMOTE_DIR}
    
    echo "🔍 检查服务状态..."
    if pgrep -f "node.*server.js.*${SERVICE_PORT}" > /dev/null; then
        echo "⚠️ 服务已在运行中"
        echo "📡 服务地址: http://${SERVER_HOST}:${SERVICE_PORT}"
        exit 0
    fi
    
    echo "🚀 启动服务..."
    nohup node server.js > ${SERVICE_NAME}.log 2>&1 &
    
    echo "⏳ 等待服务启动..."
    sleep 3
    
    if pgrep -f "node.*server.js.*${SERVICE_PORT}" > /dev/null; then
        echo "✅ 服务启动成功！"
        echo "📡 服务地址: http://${SERVER_HOST}:${SERVICE_PORT}"
        
        echo "🧪 测试健康检查..."
        curl -s http://localhost:${SERVICE_PORT}/health | head -c 200
        echo ""
    else
        echo "❌ 服务启动失败！"
        echo "📋 查看日志:"
        tail -10 ${SERVICE_NAME}.log
        exit 1
    fi
EOF 