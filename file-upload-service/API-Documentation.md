# 抖音视频解析和分析 API 文档

## 服务信息
- **服务名称**: Google Gemini文件上传与视频理解服务
- **版本**: 4.0.0
- **端口**: 3002
- **基础URL**: `http://localhost:3002` (本地) / `http://165.154.134.82:3002` (远程)

## 抖音视频相关接口

### 1. 抖音视频解析和分析接口

**接口**: `POST /analyze-douyin`

**功能**: 解析抖音视频分享链接，获取真实视频URL，并使用Google Gemini API进行视频内容分析

**请求参数**:

| 参数名 | 类型 | 必需 | 说明 | 示例 |
|--------|------|------|------|------|
| `douyinUrl` | string | ✅ | 抖音视频分享链接 | `"https://v.douyin.com/zwoc5ILJGYk/"` |
| `prompt` | string | ✅ | 视频分析提示词 | `"请分析这个视频的内容"` |
| `model` | string | ✅ | Google Gemini模型名称 | `"gemini-1.5-flash"` |
| `apiKey` | string | ✅ | Google API密钥 | `"AIzaSyBJJJJJJJJJJJJJJJJJJJJJJJJJJJJJJJJJ"` |
| `token` | string | ❌ | 第三方解析服务认证token | `"f0515f1d146df58208898174589f9324"` |
| `parseParams` | string | ❌ | 第三方解析服务参数 | `"c4ddda703dbe412f62ea1447b1a6259213a3ee0b3828b72a204c0b4a719d335e"` |
| `startOffset` | string | ❌ | 视频开始时间偏移 | `"10s"` |
| `endOffset` | string | ❌ | 视频结束时间偏移 | `"60s"` |
| `fps` | number | ❌ | 自定义帧速率 | `1` |
| `mediaResolution` | string | ❌ | 媒体分辨率 | `"low"` 或 `"default"` |

**支持的模型**:
- `gemini-1.5-flash` (推荐)
- `gemini-1.5-pro`
- `gemini-2.0-flash`

**请求示例**:
```bash
curl -X POST http://localhost:3002/analyze-douyin \
  -H "Content-Type: application/json" \
  -d '{
    "douyinUrl": "https://v.douyin.com/zwoc5ILJGYk/",
    "prompt": "请详细分析这个视频的内容，包括场景、人物、动作等",
    "model": "gemini-1.5-flash",
    "apiKey": "你的Google API密钥",
    "token": "f0515f1d146df58208898174589f9324",
    "parseParams": "c4ddda703dbe412f62ea1447b1a6259213a3ee0b3828b72a204c0b4a719d335e",
    "startOffset": "5s",
    "endOffset": "30s",
    "fps": 2
  }'
```

**响应示例**:
```json
{
  "success": true,
  "message": "抖音视频分析完成",
  "data": {
    "analysis": {
      "candidates": [{
        "content": {
          "parts": [{
            "text": "这是一个关于上门做饭的视频..."
          }]
        }
      }]
    },
    "parseInfo": {
      "originalUrl": "https://v.douyin.com/zwoc5ILJGYk/",
      "parsedVideoUrl": "https://v3-cold2.douyinvod.com/...",
      "parseSuccess": true
    },
    "requestInfo": {
      "model": "gemini-1.5-flash",
      "prompt": "请详细分析这个视频的内容...",
      "startOffset": "5s",
      "endOffset": "30s",
      "fps": 2
    }
  }
}
```

### 2. 批量抖音视频解析接口

**接口**: `POST /parse-douyin-batch`

**功能**: 批量解析抖音视频分享链接，获取真实视频URL（仅解析，不进行视频分析）

**请求参数**:

| 参数名 | 类型 | 必需 | 说明 | 示例 |
|--------|------|------|------|------|
| `urls` | array | ✅ | 抖音视频URL数组（最多10个） | `["https://v.douyin.com/zwoc5ILJGYk/", "https://v.douyin.com/abc123/"]` |
| `token` | string | ❌ | 第三方解析服务认证token | `"f0515f1d146df58208898174589f9324"` |
| `parseParams` | string | ❌ | 第三方解析服务参数 | `"c4ddda703dbe412f62ea1447b1a6259213a3ee0b3828b72a204c0b4a719d335e"` |

**请求示例**:
```bash
curl -X POST http://localhost:3002/parse-douyin-batch \
  -H "Content-Type: application/json" \
  -d '{
    "urls": [
      "https://v.douyin.com/zwoc5ILJGYk/",
      "https://v.douyin.com/abc123/"
    ],
    "token": "f0515f1d146df58208898174589f9324",
    "parseParams": "c4ddda703dbe412f62ea1447b1a6259213a3ee0b3828b72a204c0b4a719d335e"
  }'
```

**响应示例**:
```json
{
  "success": true,
  "message": "批量解析完成: 2/2 成功",
  "data": {
    "results": [
      {
        "index": 1,
        "originalUrl": "https://v.douyin.com/zwoc5ILJGYk/",
        "success": true,
        "videoUrl": "https://v3-cold2.douyinvod.com/...",
        "parseResult": {
          "status": 200,
          "success": true,
          "data": {
            "title": "上门做饭 这次真的沦陷了...",
            "like": 87342,
            "comment": 1778,
            "collect": 7820
          }
        },
        "authMethod": "with-token",
        "error": null
      }
    ],
    "summary": {
      "total": 2,
      "success": 2,
      "failed": 0,
      "successRate": "100.0%"
    }
  }
}
```

## 参数详细说明

### token 参数
这是第三方解析服务的认证token，用于验证请求的合法性。token会定期失效，需要用户及时更新。

**默认值**: `"f0515f1d146df58208898174589f9324"`
**重要提示**: 
- token具有时效性，失效后需要获取新的token
- 建议用户定期更新token以确保解析服务正常工作
- 如果不提供token，系统会使用默认值，但可能因为失效而导致解析失败

### parseParams 参数
这是第三方解析服务的认证参数，用于验证请求的合法性。如果不提供，系统会使用默认值。

**默认值**: `"c4ddda703dbe412f62ea1447b1a6259213a3ee0b3828b72a204c0b4a719d335e"`

### 视频分析参数

#### startOffset 和 endOffset
- **格式**: 时间字符串，如 `"10s"`, `"1m30s"`, `"90s"`
- **用途**: 指定分析视频的时间段
- **示例**: 
  - `"startOffset": "10s"` - 从第10秒开始
  - `"endOffset": "60s"` - 到第60秒结束

#### fps (帧速率)
- **类型**: 数字
- **默认值**: 1
- **用途**: 控制视频采样的帧速率，数值越高分析越详细但耗时更长
- **推荐值**: 1-5

#### mediaResolution (媒体分辨率)
- **可选值**: `"low"` 或 `"default"`
- **用途**: 控制视频分析的分辨率
- **说明**: 
  - `"low"`: 低分辨率，处理速度快，支持更长视频
  - `"default"`: 默认分辨率，质量更好

## 错误处理

### 常见错误类型

1. **参数错误**:
```json
{
  "success": false,
  "message": "请提供抖音视频URL",
  "error": "Douyin URL is required"
}
```

2. **API密钥错误**:
```json
{
  "success": false,
  "message": "API key not valid. Please pass a valid API key.",
  "error": "Request failed with status code 400"
}
```

3. **解析失败**:
```json
{
  "success": false,
  "message": "抖音视频分析失败",
  "error": "网络请求失败",
  "troubleshooting": {
    "suggestions": [
      "检查抖音视频链接是否有效",
      "确认视频是否为公开可访问",
      "尝试使用不同的parseParams参数",
      "检查网络连接是否正常"
    ]
  }
}
```

## 智能降级机制

当第三方解析服务失败时，系统会自动：

1. **多重认证尝试**: 先尝试带token认证，失败后尝试无认证方式
2. **智能降级**: 如果解析完全失败，会直接使用原始抖音URL尝试分析
3. **错误恢复**: 提供详细的错误信息和建议

## 性能优化

### 批量解析优化
- **延迟控制**: 批量解析时自动添加1秒延迟，避免请求过于频繁
- **并发限制**: 最多支持10个视频同时解析
- **超时控制**: 每个请求30秒超时

### 视频分析优化
- **智能等待**: 支持等待文件处理完成
- **分辨率控制**: 可选择低分辨率以提高处理速度
- **时间段分析**: 支持指定时间段，减少处理时间

## 使用建议

1. **API密钥管理**: 请妥善保管您的Google API密钥，不要在客户端代码中暴露
2. **请求频率**: 建议控制请求频率，避免触发第三方服务的限制
3. **错误重试**: 遇到网络错误时可以重试，系统有自动降级机制
4. **参数优化**: 根据需求调整fps和分辨率参数，平衡质量和速度

## 技术支持

如果遇到问题，请检查：
1. 抖音视频链接是否有效且公开可访问
2. Google API密钥是否正确且有足够配额
3. 网络连接是否正常
4. 参数格式是否正确

更多技术细节请参考开发日志：`devlog/devlog-2025-06-10-抖音视频解析功能.md` 