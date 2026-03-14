# Google Gemini 文件上传与视频理解服务

基于Google Gemini API的文件上传和视频分析服务，支持多种工作流程和媒体格式。

## 🚀 服务特性

- **智能MIME类型检测**: 自动根据文件扩展名修正MIME类型
- **灵活的等待机制**: 可配置是否等待文件处理完成
- **地理位置限制处理**: 自动处理API访问限制
- **详细的错误处理**: 提供具体的错误信息和建议
- **支持多种媒体格式**: 视频、图片、音频、文档等
- **时间段分析**: 支持视频特定时间段分析
- **自定义帧速率**: 优化视频处理性能
- **分辨率控制**: 支持低分辨率模式节省token

## 📡 服务信息

- **服务地址**: `http://165.154.134.82:3002`
- **最大文件大小**: 100MB
- **最大视频长度**: 2小时（默认分辨率）/ 6小时（低分辨率）
- **支持的模型**: `gemini-2.0-flash`, `gemini-2.5-flash`, `gemini-1.5-pro`

## 🎯 API 端点

### 1. 一体化上传分析 (推荐) ⭐

**端点**: `POST /upload-and-analyze`

**描述**: 一步完成文件上传和视频分析，最简单易用的接口。

**请求参数** (multipart/form-data):
- `file`: 上传的文件 (必需)
- `model`: 模型名称 (必需)
- `apiKey`: Google API密钥 (必需)
- `prompt`: 分析提示词 (必需)
- `displayName`: 文件显示名称 (可选)
- `startOffset`: 开始时间偏移 (可选，格式: "1250s")
- `endOffset`: 结束时间偏移 (可选，格式: "1570s")
- `fps`: 自定义帧速率 (可选，默认1)
- `mediaResolution`: 媒体分辨率 (可选，"low"或"default")
- `waitForProcessing`: 是否等待文件处理完成 (可选，默认true)
- `maxWaitTime`: 最大等待时间(秒) (可选，默认180，范围10-600)

**示例请求**:
```bash
curl -X POST http://165.154.134.82:3002/upload-and-analyze \
  -F 'model=gemini-1.5-pro' \
  -F 'apiKey=YOUR_API_KEY' \
  -F 'prompt=请详细描述这个视频的内容，包括场景、人物、动作等' \
  -F 'waitForProcessing=true' \
  -F 'maxWaitTime=180' \
  -F 'file=@video.mp4'
```

**高级示例** (视频片段分析):
```bash
curl -X POST http://165.154.134.82:3002/upload-and-analyze \
  -F 'model=gemini-1.5-pro' \
  -F 'apiKey=YOUR_API_KEY' \
  -F 'prompt=分析视频中的关键动作' \
  -F 'startOffset=30s' \
  -F 'endOffset=120s' \
  -F 'fps=2' \
  -F 'mediaResolution=low' \
  -F 'file=@video.mp4'
```

### 2. 单独文件上传

**端点**: `POST /upload-file`

**描述**: 仅上传文件到Google Gemini API，返回文件URI供后续使用。

**请求参数** (multipart/form-data):
- `file`: 上传的文件 (必需)
- `model`: 模型名称 (必需)
- `apiKey`: Google API密钥 (必需)
- `displayName`: 文件显示名称 (可选)

**示例请求**:
```bash
curl -X POST http://165.154.134.82:3002/upload-file \
  -F 'model=gemini-1.5-pro' \
  -F 'apiKey=YOUR_API_KEY' \
  -F 'displayName=我的视频文件' \
  -F 'file=@video.mp4'
```

**响应示例**:
```json
{
  "success": true,
  "message": "文件上传成功",
  "data": {
    "file": {
      "file": {
        "name": "files/abc123",
        "displayName": "video.mp4",
        "mimeType": "video/mp4",
        "uri": "https://generativelanguage.googleapis.com/v1beta/files/abc123"
      }
    }
  }
}
```

### 3. 分析已上传视频

**端点**: `POST /analyze-uploaded-video`

**描述**: 使用已上传文件的URI进行视频分析。

**请求参数** (JSON):
- `fileUri`: 文件URI (必需)
- `model`: 模型名称 (必需)
- `apiKey`: Google API密钥 (必需)
- `prompt`: 分析提示词 (必需)
- `startOffset`: 开始时间偏移 (可选)
- `endOffset`: 结束时间偏移 (可选)
- `fps`: 自定义帧速率 (可选)
- `mediaResolution`: 媒体分辨率 (可选)
- `waitForProcessing`: 是否等待文件处理完成 (可选，默认true)

**示例请求**:
```bash
curl -X POST http://165.154.134.82:3002/analyze-uploaded-video \
  -H "Content-Type: application/json" \
  -d '{
    "fileUri": "https://generativelanguage.googleapis.com/v1beta/files/abc123",
    "model": "gemini-1.5-pro",
    "apiKey": "YOUR_API_KEY",
    "prompt": "请分析视频中的关键信息",
    "startOffset": "10s",
    "endOffset": "60s"
  }'
```

### 4. YouTube视频分析

**端点**: `POST /analyze-youtube`

**描述**: 直接分析YouTube视频内容。

**请求参数** (JSON):
- `youtubeUrl`: YouTube视频URL (必需)
- `model`: 模型名称 (必需)
- `apiKey`: Google API密钥 (必需)
- `prompt`: 分析提示词 (必需)
- `startOffset`: 开始时间偏移 (可选)
- `endOffset`: 结束时间偏移 (可选)

**示例请求**:
```bash
curl -X POST http://165.154.134.82:3002/analyze-youtube \
  -H "Content-Type: application/json" \
  -d '{
    "youtubeUrl": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "model": "gemini-1.5-pro",
    "apiKey": "YOUR_API_KEY",
    "prompt": "总结这个视频的主要内容"
  }'
```

### 5. 服务状态检查

**健康检查**: `GET /health`
```bash
curl http://165.154.134.82:3002/health
```

**服务信息**: `GET /info`
```bash
curl http://165.154.134.82:3002/info
```

## 🎬 支持的媒体格式

### 视频格式
- MP4 (`video/mp4`)
- AVI (`video/avi`)
- MOV (`video/mov`)
- WMV (`video/wmv`)
- WebM (`video/webm`)
- FLV (`video/x-flv`)
- 3GP (`video/3gpp`)
- MKV (`video/x-matroska`)
- M4V (`video/mp4`)
- MPG/MPEG (`video/mpeg`)

### 其他格式
- 图片: JPG, PNG, GIF, BMP, WebP
- 文档: PDF, TXT, DOC, DOCX
- 音频: 各种音频格式

## 🔧 工作流程

### 方式1: 一体化流程 (推荐)
```bash
# 一步完成上传和分析
POST /upload-and-analyze
```

### 方式2: 分步流程
```bash
# 步骤1: 上传文件
POST /upload-file

# 步骤2: 分析文件
POST /analyze-uploaded-video
```

### 方式3: YouTube分析
```bash
# 直接分析YouTube视频
POST /analyze-youtube
```

## ⚡ 性能优化建议

### 1. 等待策略
- `waitForProcessing=true`: 等待文件处理完成（推荐，更稳定）
- `waitForProcessing=false`: 立即尝试分析（可能失败，需重试）

### 2. 分辨率设置
- `mediaResolution=default`: 默认分辨率（更高质量）
- `mediaResolution=low`: 低分辨率（节省token，处理更快）

### 3. 时间段分析
- 使用 `startOffset` 和 `endOffset` 分析视频片段
- 减少处理时间和token消耗

### 4. 帧速率控制
- 使用 `fps` 参数控制视频采样频率
- 较低的fps可以减少处理时间

## 🐛 常见问题

### Q: 文件上传失败，提示MIME类型不支持
**A**: 服务会自动根据文件扩展名修正MIME类型，确保文件扩展名正确。

### Q: 视频分析时提示文件不在ACTIVE状态
**A**: 设置 `waitForProcessing=true` 并增加 `maxWaitTime` 参数。

### Q: 分析超时
**A**: 
- 增加 `maxWaitTime` 参数
- 使用 `mediaResolution=low` 降低分辨率
- 使用时间段分析而非全视频分析

### Q: Token消耗过多
**A**: 
- 使用 `mediaResolution=low`
- 降低 `fps` 值
- 分析视频片段而非完整视频

## 📊 响应格式

### 成功响应
```json
{
  "success": true,
  "message": "操作成功",
  "data": {
    "uploadInfo": { /* 上传信息 */ },
    "analysis": { /* 分析结果 */ },
    "requestInfo": { /* 请求信息 */ }
  }
}
```

### 错误响应
```json
{
  "success": false,
  "message": "错误描述",
  "error": "详细错误信息",
  "details": { /* API错误详情 */ },
  "suggestion": "解决建议"
}
```

## 🔑 获取API密钥

1. 访问 [Google AI Studio](https://aistudio.google.com/)
2. 创建新项目或选择现有项目
3. 生成API密钥
4. 在请求中使用该密钥

## 🌟 最佳实践

1. **使用一体化接口**: `/upload-and-analyze` 是最简单的方式
2. **设置合理的等待时间**: 大文件需要更长的处理时间
3. **优化提示词**: 清晰、具体的提示词能获得更好的分析结果
4. **处理错误**: 实现重试机制和错误处理
5. **监控使用**: 注意API配额和token消耗

## 📈 使用统计

服务支持以下操作的token统计：
- 提示词token数量
- 视频处理token数量
- 响应token数量
- 按模态分类的详细统计

## 📚 相关文档

- **[性能分析与优化指南](./PERFORMANCE.md)** - 详细的性能对比分析和优化建议
- [Google Gemini API视频理解文档](https://ai.google.dev/gemini-api/docs/video-understanding?hl=zh-cn)
- [Google Gemini API文件上传文档](https://ai.google.dev/api/files?hl=zh-cn#files_create_image-JAVASCRIPT)

## 📚 API 使用指南

### 4. 一体化上传和分析 (推荐)

**POST** `/upload-and-analyze`

一次请求完成文件上传和视频分析的完整流程。

#### 请求参数

| 参数 | 类型 | 必需 | 说明 |
|------|------|------|------|
| `file` | File | ✅ | 要上传的文件 |
| `model` | String | ✅ | 模型名称 |
| `apiKey` | String | ✅ | Google API密钥 |
| `prompt` | String | ✅ | 分析提示词 |
| `displayName` | String | ❌ | 文件显示名称 |
| `startOffset` | String | ❌ | 开始时间偏移，格式："1250s" |
| `endOffset` | String | ❌ | 结束时间偏移，格式："1570s" |
| `fps` | Number | ❌ | 自定义帧速率，默认1 |
| `mediaResolution` | String | ❌ | 媒体分辨率："low"或"default" |
| `waitForProcessing` | Boolean | ❌ | 是否等待文件处理完成，默认true |
| `maxWaitTime` | Number | ❌ | 最大等待时间（秒），默认180，范围10-600 |

#### ⏱️ maxWaitTime 推荐设置

文件大小决定处理时间，建议根据文件大小设置合适的等待时间：

- **小文件 (<10MB)**: 60-120秒
- **中等文件 (10-50MB)**: 120-300秒  
- **大文件 (>50MB)**: 300-600秒
- **视频文件**: 通常需要更长处理时间

#### 示例代码

**基础使用：**
```javascript
const formData = new FormData();
formData.append('file', file);
formData.append('model', 'gemini-2.0-flash');
formData.append('apiKey', 'YOUR_API_KEY');
formData.append('prompt', '请描述这个视频的内容');

const response = await fetch('http://165.154.134.82:3002/upload-and-analyze', {
    method: 'POST',
    body: formData
});
```

**高级配置：**
```javascript
const formData = new FormData();
formData.append('file', file);
formData.append('model', 'gemini-2.0-flash');
formData.append('apiKey', 'YOUR_API_KEY');
formData.append('prompt', '分析视频中的关键场景');
formData.append('mediaResolution', 'low'); // 提高处理速度
formData.append('maxWaitTime', '300'); // 5分钟等待时间
formData.append('startOffset', '30s'); // 从30秒开始
formData.append('endOffset', '120s'); // 到120秒结束

const response = await fetch('http://165.154.134.82:3002/upload-and-analyze', {
    method: 'POST',
    body: formData
});
```

**快速模式（跳过等待）：**
```javascript
const formData = new FormData();
formData.append('file', file);
formData.append('model', 'gemini-2.0-flash');
formData.append('apiKey', 'YOUR_API_KEY');
formData.append('prompt', '快速分析视频内容');
formData.append('waitForProcessing', 'false'); // 不等待处理完成
formData.append('maxWaitTime', '60'); // 减少等待时间

const response = await fetch('http://165.154.134.82:3002/upload-and-analyze', {
    method: 'POST',
    body: formData
});
```

---

**服务版本**: 3.0.0  
**部署地址**: http://165.154.134.82:3002  
**更新时间**: 2025-06-09 