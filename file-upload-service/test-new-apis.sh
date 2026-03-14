#!/bin/bash

# Google Gemini文件上传与视频理解服务 - 新功能测试脚本
# 版本: 3.0.0

# 配置
API_BASE_URL="http://165.154.134.82:3002"
API_KEY="AIzaSyAINmA2yUT6psOiBXwtaK3OaF_FefUmciw"  # 用户提供的有效API密钥
MODEL="gemini-1.5-pro"

echo "🎥 Google Gemini视频理解服务 - 新功能测试"
echo "服务地址: $API_BASE_URL"
echo "========================================================"

# 测试1: 检查服务状态
echo ""
echo "📡 测试1: 检查服务状态"
echo "--------------------"
curl -s -X GET "$API_BASE_URL/health" | jq .

# 测试2: 获取服务信息（包含新API）
echo ""
echo "📋 测试2: 获取服务信息（查看新API端点）"
echo "----------------------------------------"
curl -s -X GET "$API_BASE_URL/info" | jq .endpoints

# 测试3: 测试analyze-uploaded-video接口（使用示例URI）
echo ""
echo "🔄 测试3: 测试 analyze-uploaded-video 接口"
echo "----------------------------------------"
echo "注意: 这需要一个有效的文件URI，此测试可能会失败（正常现象）"

curl -s -X POST "$API_BASE_URL/analyze-uploaded-video" \
  -H "Content-Type: application/json" \
  -d "{
    \"fileUri\": \"https://generativelanguage.googleapis.com/v1beta/files/example-file-id\",
    \"model\": \"$MODEL\",
    \"apiKey\": \"$API_KEY\",
    \"prompt\": \"请描述这个视频的内容\",
    \"fps\": 1,
    \"mediaResolution\": \"low\"
  }" | jq .

# 测试4: 测试upload-and-analyze接口（需要实际文件）
echo ""
echo "🚀 测试4: 测试 upload-and-analyze 接口"
echo "------------------------------------"
echo "注意: 此测试需要test-video.mp4文件，如果文件不存在会返回错误"

if [ -f "test-video.mp4" ]; then
    echo "找到测试视频文件，开始上传和分析..."
    curl -s -X POST "$API_BASE_URL/upload-and-analyze" \
      -F "file=@test-video.mp4" \
      -F "model=$MODEL" \
      -F "apiKey=$API_KEY" \
      -F "prompt=请分析这个视频的主要内容" \
      -F "displayName=Test Video" \
      -F "fps=1" \
      -F "mediaResolution=low" | jq .
else
    echo "⚠️  测试视频文件 test-video.mp4 不存在，跳过实际上传测试"
    echo "模拟请求（仅测试参数验证）:"
    curl -s -X POST "$API_BASE_URL/upload-and-analyze" \
      -F "model=$MODEL" \
      -F "apiKey=$API_KEY" \
      -F "prompt=测试提示词" | jq .
fi

# 测试5: 测试YouTube分析功能（对比）
echo ""
echo "📺 测试5: 测试 YouTube 视频分析功能（对比）"
echo "----------------------------------------"
echo "分析一个经典的测试视频（前30秒）..."

curl -s -X POST "$API_BASE_URL/analyze-youtube" \
  -H "Content-Type: application/json" \
  -d "{
    \"youtubeUrl\": \"https://www.youtube.com/watch?v=dQw4w9WgXcQ\",
    \"model\": \"$MODEL\",
    \"apiKey\": \"$API_KEY\",
    \"prompt\": \"请简要描述这个视频的内容和风格\",
    \"startOffset\": \"0s\",
    \"endOffset\": \"30s\"
  }" | jq .

echo ""
echo "🎉 测试完成！"
echo ""
echo "📝 新功能总结："
echo "✨ POST /analyze-uploaded-video - 使用已上传文件URI进行视频分析"
echo "✨ POST /upload-and-analyze - 上传文件并自动进行视频分析（一体化）"
echo ""
echo "💡 使用场景："
echo "• 分步操作: upload-file → analyze-uploaded-video（适合需要复用文件的场景）"
echo "• 一体化操作: upload-and-analyze（适合一次性分析需求，推荐）"
echo "• YouTube分析: analyze-youtube（适合YouTube视频）"
echo ""
echo "🔧 提示："
echo "• 如需测试完整的上传和分析功能，请准备test-video.mp4文件"
echo "• 确保API密钥有效且有足够的配额"
echo "• 大文件上传可能需要较长时间，请耐心等待" 