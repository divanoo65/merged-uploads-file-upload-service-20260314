#!/bin/bash

# Google Gemini视频分析 - 轮询等待功能测试脚本

# 配置
API_BASE_URL="http://165.154.134.82:3002"
API_KEY="AIzaSyAINmA2yUT6psOiBXwtaK3OaF_FefUmciw"
MODEL="gemini-2.0-flash"

echo "🔄 Google Gemini视频分析 - 轮询等待功能测试"
echo "=========================================================="
echo "这个脚本演示了如何使用轮询等待功能分析已上传的视频文件"
echo ""

# 测试1: 使用轮询等待功能分析视频（推荐方式）
echo "📡 测试1: 启用轮询等待功能的视频分析（推荐）"
echo "------------------------------------------------------"
echo "✨ 特点: 自动等待文件处理完成，然后进行分析"
echo "⏰ 处理时间: 可能需要1-60秒等待文件处理完成"
echo ""

FILE_URI="https://generativelanguage.googleapis.com/v1beta/files/w9da6oc0wz15"

echo "开始分析文件: $FILE_URI"
echo ""

curl -s -X POST "$API_BASE_URL/analyze-uploaded-video" \
  -H "Content-Type: application/json" \
  -d "{
    \"fileUri\": \"$FILE_URI\",
    \"model\": \"$MODEL\",
    \"apiKey\": \"$API_KEY\",
    \"prompt\": \"请分析这个视频的主要内容，并告诉我你看到了什么\",
    \"mediaResolution\": \"low\",
    \"waitForProcessing\": true
  }" | jq '
  {
    success: .success,
    message: .message,
    analysisText: .data.analysis.candidates[0].content.parts[0].text,
    tokenUsage: .data.analysis.usageMetadata,
    waitForProcessing: .data.requestInfo.waitForProcessing
  }'

echo ""
echo "---"
echo ""

# 测试2: 跳过轮询等待（可能失败）
echo "⚡ 测试2: 跳过轮询等待的视频分析（对比）"
echo "------------------------------------------------------"
echo "⚠️  特点: 直接尝试分析，如果文件未处理完成可能失败"
echo "🚀 处理时间: 立即响应"
echo ""

curl -s -X POST "$API_BASE_URL/analyze-uploaded-video" \
  -H "Content-Type: application/json" \
  -d "{
    \"fileUri\": \"$FILE_URI\",
    \"model\": \"$MODEL\",
    \"apiKey\": \"$API_KEY\",
    \"prompt\": \"快速分析这个视频\",
    \"waitForProcessing\": false
  }" | jq '
  {
    success: .success,
    message: .message,
    error: .error,
    waitForProcessing: .data.requestInfo.waitForProcessing // false
  }'

echo ""
echo "🎉 测试完成！"
echo ""
echo "📝 功能总结："
echo "✅ waitForProcessing: true  - 智能等待文件处理完成（推荐）"
echo "⚡ waitForProcessing: false - 跳过等待直接尝试分析"
echo ""
echo "💡 使用建议："
echo "• 对于刚上传的文件，建议设置 waitForProcessing: true"
echo "• 对于确定已处理完成的文件，可以设置 waitForProcessing: false 加快响应"
echo "• 系统会自动检测地理位置限制并智能处理"
echo ""
echo "🛠 技术细节："
echo "• 最多轮询30次，每次间隔2秒"
echo "• 自动检测文件状态: PROCESSING → ACTIVE"
echo "• 支持地理位置限制的fallback处理" 