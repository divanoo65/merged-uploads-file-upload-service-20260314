#!/bin/bash

# 文件上传服务状态检查脚本
SERVICE_NAME="file-upload-service"
SERVICE_PORT="3002"
SERVER_HOST="165.154.134.82"
SERVER_USER="root"
REMOTE_DIR="/root/trae/services/${SERVICE_NAME}"

echo "🔍 检查Google Gemini文件上传服务状态..."

ssh ${SERVER_USER}@${SERVER_HOST} << EOF
    echo "📊 服务状态检查"
    echo "=================="
    
    # 检查进程
    PID=\$(pgrep -f "node.*server.js.*${SERVICE_PORT}")
    if [ -n "\$PID" ]; then
        echo "✅ 服务运行中 (PID: \$PID)"
        echo "📡 服务地址: http://${SERVER_HOST}:${SERVICE_PORT}"
        
        # 检查端口
        if netstat -tlnp | grep ":${SERVICE_PORT}" > /dev/null; then
            echo "✅ 端口 ${SERVICE_PORT} 正在监听"
        else
            echo "❌ 端口 ${SERVICE_PORT} 未监听"
        fi
        
        # 测试健康检查
        echo ""
        echo "🧪 健康检查测试:"
        curl -s -w "HTTP状态码: %{http_code}\n" http://localhost:${SERVICE_PORT}/health || echo "❌ 健康检查失败"
        
    else
        echo "❌ 服务未运行"
    fi
    
    echo ""
    echo "📋 最近日志 (最后10行):"
    echo "========================"
    if [ -f "${REMOTE_DIR}/${SERVICE_NAME}.log" ]; then
        tail -10 "${REMOTE_DIR}/${SERVICE_NAME}.log"
    else
        echo "📝 日志文件不存在"
    fi
    
    echo ""
    echo "💾 磁盘使用情况:"
    echo "================"
    df -h ${REMOTE_DIR} 2>/dev/null || df -h /
    
    echo ""
    echo "🖥️ 系统资源:"
    echo "============"
    echo "内存使用: \$(free -h | grep Mem | awk '{print \$3"/"\$2}')"
    echo "CPU负载: \$(uptime | awk -F'load average:' '{print \$2}')"
EOF 