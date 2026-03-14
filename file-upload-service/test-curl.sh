#!/bin/bash

# Google Gemini文件上传服务测试脚本
SERVER_URL="http://165.154.134.82:3002"

echo "🧪 Google Gemini文件上传服务测试"
echo "=================================="

# 测试健康检查
echo "1. 测试健康检查..."
curl -s "${SERVER_URL}/health" | jq . 2>/dev/null || curl -s "${SERVER_URL}/health"
echo -e "\n"

# 测试服务信息
echo "2. 测试服务信息..."
curl -s "${SERVER_URL}/info" | jq . 2>/dev/null || curl -s "${SERVER_URL}/info"
echo -e "\n"

# 测试参数验证
echo "3. 测试参数验证（无文件）..."
curl -s -X POST "${SERVER_URL}/upload-file" | jq . 2>/dev/null || curl -s -X POST "${SERVER_URL}/upload-file"
echo -e "\n"

# 创建测试文件
echo "4. 创建测试文件..."
TEST_FILE="/tmp/gemini-test.txt"
echo "这是一个测试文件，用于测试Google Gemini文件上传API。
创建时间: $(date)
测试内容: Hello, Gemini API!" > "$TEST_FILE"
echo "✅ 测试文件已创建: $TEST_FILE"
echo -e "\n"

# 测试文件上传（需要API密钥）
echo "5. 测试文件上传..."
if [ -z "$GOOGLE_API_KEY" ]; then
    echo "⚠️ 警告: 请设置环境变量GOOGLE_API_KEY来测试文件上传功能"
    echo "📝 使用方法: GOOGLE_API_KEY=your_key ./test-curl.sh"
else
    echo "📤 开始上传文件..."
    curl -X POST "${SERVER_URL}/upload-file" \
        -F "file=@${TEST_FILE}" \
        -F "model=gemini-2.0-flash" \
        -F "apiKey=${GOOGLE_API_KEY}" \
        -F "displayName=gemini-test-file.txt" \
        | jq . 2>/dev/null || curl -X POST "${SERVER_URL}/upload-file" \
        -F "file=@${TEST_FILE}" \
        -F "model=gemini-2.0-flash" \
        -F "apiKey=${GOOGLE_API_KEY}" \
        -F "displayName=gemini-test-file.txt"
fi

# 清理测试文件
echo -e "\n"
echo "🧹 清理测试文件..."
rm -f "$TEST_FILE"
echo "✅ 测试完成！" 