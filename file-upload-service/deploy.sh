#!/bin/bash

# 文件上传服务部署脚本
echo "🚀 开始部署Google Gemini文件上传服务..."

# 服务器配置
SERVER_HOST="165.154.134.82"
SERVER_USER="root"
SERVICE_NAME="file-upload-service"
SERVICE_PORT="3002"
REMOTE_DIR="/root/trae/services/${SERVICE_NAME}"

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${YELLOW}📦 准备部署文件...${NC}"

# 创建临时部署目录
TEMP_DIR="../../deploy_temp/${SERVICE_NAME}"
mkdir -p "$TEMP_DIR"

# 复制服务文件
cp package.json "$TEMP_DIR/"
cp server.js "$TEMP_DIR/"

echo -e "${GREEN}✅ 文件准备完成${NC}"

echo -e "${YELLOW}🔄 连接服务器并部署...${NC}"

# SSH到服务器并执行部署
ssh ${SERVER_USER}@${SERVER_HOST} << EOF
    echo "📁 创建服务目录..."
    mkdir -p ${REMOTE_DIR}
    
    echo "🛑 停止现有服务..."
    pkill -f "node.*server.js.*${SERVICE_PORT}" || echo "没有运行中的服务"
    
    echo "⏳ 等待服务完全停止..."
    sleep 2
EOF

echo -e "${YELLOW}📤 上传文件到服务器...${NC}"

# 上传文件
scp -r "$TEMP_DIR"/* ${SERVER_USER}@${SERVER_HOST}:${REMOTE_DIR}/

echo -e "${YELLOW}🔧 在服务器上安装依赖并启动服务...${NC}"

# 在服务器上安装依赖并启动服务
ssh ${SERVER_USER}@${SERVER_HOST} << EOF
    cd ${REMOTE_DIR}
    
    echo "📦 安装依赖..."
    npm install --production
    
    echo "🚀 启动服务..."
    nohup node server.js > ${SERVICE_NAME}.log 2>&1 &
    
    echo "⏳ 等待服务启动..."
    sleep 3
    
    echo "🔍 检查服务状态..."
    if pgrep -f "node.*server.js.*${SERVICE_PORT}" > /dev/null; then
        echo "✅ 服务启动成功！"
        echo "📡 服务地址: http://${SERVER_HOST}:${SERVICE_PORT}"
        
        echo "🧪 测试健康检查..."
        curl -s http://localhost:${SERVICE_PORT}/health | head -c 200
        echo ""
    else
        echo "❌ 服务启动失败！"
        echo "📋 查看日志:"
        tail -20 ${SERVICE_NAME}.log
        exit 1
    fi
EOF

# 清理临时文件
rm -rf "$TEMP_DIR"

if [ $? -eq 0 ]; then
    echo -e "${GREEN}🎉 部署成功！${NC}"
    echo -e "${GREEN}📡 服务地址: http://${SERVER_HOST}:${SERVICE_PORT}${NC}"
    echo -e "${GREEN}🔍 健康检查: http://${SERVER_HOST}:${SERVICE_PORT}/health${NC}"
    echo -e "${GREEN}📋 服务信息: http://${SERVER_HOST}:${SERVICE_PORT}/info${NC}"
else
    echo -e "${RED}❌ 部署失败！${NC}"
    exit 1
fi 