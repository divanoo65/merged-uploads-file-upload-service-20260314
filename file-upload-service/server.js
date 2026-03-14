const express = require('express');
const cors = require('cors');
const multer = require('multer');
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3002;

// 中间件配置
app.use(cors());
app.use(express.json());

// 配置multer用于处理文件上传
const upload = multer({ 
    dest: 'uploads/',
    limits: {
        fileSize: 100 * 1024 * 1024 // 100MB限制
    }
});

// 确保uploads目录存在
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

/**
 * 文件上传到Google Gemini API
 * POST /upload-file
 * 
 * 请求参数:
 * - file: 上传的文件 (multipart/form-data)
 * - model: 模型名称 (form field)
 * - apiKey: Google API密钥 (form field)
 * - displayName: 文件显示名称 (form field, 可选)
 */
app.post('/upload-file', upload.single('file'), async (req, res) => {
    try {
        const { model, apiKey, displayName } = req.body;
        const uploadedFile = req.file;

        // 验证必需参数
        if (!uploadedFile) {
            return res.status(400).json({
                success: false,
                message: '请上传文件',
                error: 'No file uploaded'
            });
        }

        if (!model) {
            return res.status(400).json({
                success: false,
                message: '请提供模型名称',
                error: 'Model name is required'
            });
        }

        if (!apiKey) {
            return res.status(400).json({
                success: false,
                message: '请提供API密钥',
                error: 'API key is required'
            });
        }

        console.log('开始上传文件到Gemini API:', {
            originalName: uploadedFile.originalname,
            mimeType: uploadedFile.mimetype,
            size: uploadedFile.size,
            model: model
        });

        // 读取上传的文件
        const fileBuffer = fs.readFileSync(uploadedFile.path);
        const fileName = displayName || uploadedFile.originalname;

        // 第一步：创建可恢复上传会话
        const numBytes = uploadedFile.size;
        
        // 修正MIME类型检测
        let mimeType = uploadedFile.mimetype;
        if (mimeType === 'application/octet-stream' || !mimeType) {
            // 根据文件扩展名推断MIME类型
            const ext = path.extname(fileName).toLowerCase();
            const mimeMap = {
                '.mp4': 'video/mp4',
                '.avi': 'video/avi',
                '.mov': 'video/mov',
                '.wmv': 'video/wmv',
                '.webm': 'video/webm',
                '.flv': 'video/x-flv',
                '.3gp': 'video/3gpp',
                '.mkv': 'video/x-matroska',
                '.m4v': 'video/mp4',
                '.mpg': 'video/mpeg',
                '.mpeg': 'video/mpeg',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.png': 'image/png',
                '.gif': 'image/gif',
                '.bmp': 'image/bmp',
                '.webp': 'image/webp',
                '.pdf': 'application/pdf',
                '.txt': 'text/plain',
                '.doc': 'application/msword',
                '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            };
            
            if (mimeMap[ext]) {
                mimeType = mimeMap[ext];
                console.log(`MIME类型从 ${uploadedFile.mimetype} 修正为 ${mimeType}`);
            }
        }
        
        console.log('文件信息:', {
            originalName: fileName,
            size: numBytes,
            detectedMimeType: uploadedFile.mimetype,
            finalMimeType: mimeType
        });

        const initialResponse = await axios.post(
            `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${apiKey}`,
            {
                file: {
                    display_name: fileName
                }
            },
            {
                headers: {
                    'X-Goog-Upload-Protocol': 'resumable',
                    'X-Goog-Upload-Command': 'start',
                    'X-Goog-Upload-Header-Content-Length': numBytes.toString(),
                    'X-Goog-Upload-Header-Content-Type': mimeType,
                    'Content-Type': 'application/json'
                }
            }
        );

        // 从响应头中获取上传URL
        const uploadUrl = initialResponse.headers['x-goog-upload-url'];
        
        if (!uploadUrl) {
            throw new Error('未能获取上传URL');
        }

        console.log('获取到上传URL，开始上传文件内容...');

        // 第二步：上传文件内容
        const uploadResponse = await axios.put(uploadUrl, fileBuffer, {
            headers: {
                'Content-Length': numBytes.toString(),
                'X-Goog-Upload-Offset': '0',
                'X-Goog-Upload-Command': 'upload, finalize'
            }
        });

        console.log('文件上传成功，获得URI:', uploadResponse.data.file.uri);

        const fileUri = uploadResponse.data.file.uri;
        const fileId = uploadResponse.data.file.name;
        
        // 提取正确的文件ID（去除 "files/" 前缀）
        const actualFileId = fileId.startsWith('files/') ? fileId.substring(6) : fileId;
        console.log('文件ID信息:', { 
            fullName: fileId, 
            actualId: actualFileId,
            uri: fileUri 
        });

        // 清理临时文件
        fs.unlinkSync(uploadedFile.path);

        // 返回成功响应
        res.json({
            success: true,
            message: '文件上传成功',
            data: {
                file: uploadResponse.data,
                model: model,
                uploadInfo: {
                    originalName: uploadedFile.originalname,
                    displayName: fileName,
                    mimeType: mimeType,
                    size: numBytes
                }
            }
        });

    } catch (error) {
        console.error('文件上传失败:', error);

        // 清理临时文件
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }

        // 处理不同类型的错误
        let errorMessage = '文件上传失败';
        let statusCode = 500;

        if (error.response) {
            // API响应错误
            statusCode = error.response.status;
            errorMessage = error.response.data?.error?.message || error.response.data?.message || errorMessage;
            
            console.error('API错误响应:', {
                status: error.response.status,
                data: error.response.data
            });
        } else if (error.request) {
            // 网络错误
            errorMessage = '网络请求失败';
            console.error('网络错误:', error.message);
        } else {
            // 其他错误
            errorMessage = error.message;
            console.error('其他错误:', error.message);
        }

        res.status(statusCode).json({
            success: false,
            message: errorMessage,
            error: error.message,
            details: error.response?.data
        });
    }
});

/**
 * 视频理解分析接口
 * POST /analyze-video
 * 
 * 请求参数:
 * - fileUri: 已上传文件的URI (必需)
 * - model: 模型名称 (必需)
 * - apiKey: Google API密钥 (必需)
 * - prompt: 分析提示词 (必需)
 * - startOffset: 开始时间偏移 (可选，格式: "1250s")
 * - endOffset: 结束时间偏移 (可选，格式: "1570s")
 * - fps: 自定义帧速率 (可选，默认1)
 * - mediaResolution: 媒体分辨率 (可选，"low"或"default")
 */
app.post('/analyze-video', async (req, res) => {
    try {
        const { 
            fileUri, 
            model, 
            apiKey, 
            prompt, 
            startOffset, 
            endOffset, 
            fps,
            mediaResolution 
        } = req.body;

        // 验证必需参数
        if (!fileUri) {
            return res.status(400).json({
                success: false,
                message: '请提供文件URI',
                error: 'File URI is required'
            });
        }

        if (!model) {
            return res.status(400).json({
                success: false,
                message: '请提供模型名称',
                error: 'Model name is required'
            });
        }

        if (!apiKey) {
            return res.status(400).json({
                success: false,
                message: '请提供API密钥',
                error: 'API key is required'
            });
        }

        if (!prompt) {
            return res.status(400).json({
                success: false,
                message: '请提供分析提示词',
                error: 'Prompt is required'
            });
        }

        console.log('开始视频理解分析:', {
            fileUri: fileUri,
            model: model,
            prompt: prompt.substring(0, 100) + '...',
            startOffset: startOffset,
            endOffset: endOffset,
            fps: fps,
            mediaResolution: mediaResolution
        });

        // 构建请求内容
        const parts = [];

        // 添加文件数据部分
        const fileDataPart = {
            fileData: {
                fileUri: fileUri,
                mimeType: "video/mp4" // 根据实际文件类型调整
            }
        };

        // 如果有时间偏移或帧速率设置，添加视频元数据
        if (startOffset || endOffset || fps) {
            fileDataPart.videoMetadata = {};
            
            if (startOffset) {
                fileDataPart.videoMetadata.startOffset = startOffset;
            }
            
            if (endOffset) {
                fileDataPart.videoMetadata.endOffset = endOffset;
            }
            
            if (fps) {
                fileDataPart.videoMetadata.fps = parseInt(fps);
            }
        }

        parts.push(fileDataPart);

        // 添加文本提示
        parts.push({
            text: prompt
        });

        // 构建请求体
        const requestBody = {
            contents: [{
                parts: parts
            }]
        };

        // 如果设置了媒体分辨率，添加到生成配置中
        if (mediaResolution === 'low') {
            requestBody.generationConfig = {
                mediaResolution: 'MEDIA_RESOLUTION_LOW'
            };
        }

        console.log('发送视频分析请求到Gemini API...');

        // 发送请求到Gemini API
        const response = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            requestBody,
            {
                headers: {
                    'Content-Type': 'application/json'
                },
                timeout: 120000 // 2分钟超时
            }
        );

        console.log('视频分析完成');

        // 返回成功响应
        res.json({
            success: true,
            message: '视频分析完成',
            data: {
                analysis: response.data,
                requestInfo: {
                    fileUri: fileUri,
                    model: model,
                    prompt: prompt,
                    startOffset: startOffset,
                    endOffset: endOffset,
                    fps: fps,
                    mediaResolution: mediaResolution
                }
            }
        });

    } catch (error) {
        console.error('视频分析失败:', error);

        // 处理不同类型的错误
        let errorMessage = '视频分析失败';
        let statusCode = 500;

        if (error.response) {
            // API响应错误
            statusCode = error.response.status;
            errorMessage = error.response.data?.error?.message || error.response.data?.message || errorMessage;
            
            console.error('API错误响应:', {
                status: error.response.status,
                data: error.response.data
            });
        } else if (error.request) {
            // 网络错误
            errorMessage = '网络请求失败';
            console.error('网络错误:', error.message);
        } else {
            // 其他错误
            errorMessage = error.message;
            console.error('其他错误:', error.message);
        }

        res.status(statusCode).json({
            success: false,
            message: errorMessage,
            error: error.message,
            details: error.response?.data
        });
    }
});

/**
 * YouTube视频分析接口
 * POST /analyze-youtube
 * 
 * 请求参数:
 * - youtubeUrl: YouTube视频URL (必需)
 * - model: 模型名称 (必需)
 * - apiKey: Google API密钥 (必需)
 * - prompt: 分析提示词 (必需)
 * - startOffset: 开始时间偏移 (可选，格式: "1250s")
 * - endOffset: 结束时间偏移 (可选，格式: "1570s")
 */
app.post('/analyze-youtube', async (req, res) => {
    try {
        const { 
            youtubeUrl, 
            model, 
            apiKey, 
            prompt, 
            startOffset, 
            endOffset 
        } = req.body;

        // 验证必需参数
        if (!youtubeUrl) {
            return res.status(400).json({
                success: false,
                message: '请提供YouTube视频URL',
                error: 'YouTube URL is required'
            });
        }

        if (!model) {
            return res.status(400).json({
                success: false,
                message: '请提供模型名称',
                error: 'Model name is required'
            });
        }

        if (!apiKey) {
            return res.status(400).json({
                success: false,
                message: '请提供API密钥',
                error: 'API key is required'
            });
        }

        if (!prompt) {
            return res.status(400).json({
                success: false,
                message: '请提供分析提示词',
                error: 'Prompt is required'
            });
        }

        console.log('开始YouTube视频分析:', {
            youtubeUrl: youtubeUrl,
            model: model,
            prompt: prompt.substring(0, 100) + '...',
            startOffset: startOffset,
            endOffset: endOffset
        });

        // 构建请求内容
        const parts = [];

        // 添加YouTube视频数据部分
        const fileDataPart = {
            fileData: {
                fileUri: youtubeUrl
            }
        };

        // 如果有时间偏移，添加视频元数据
        if (startOffset || endOffset) {
            fileDataPart.videoMetadata = {};
            
            if (startOffset) {
                fileDataPart.videoMetadata.startOffset = startOffset;
            }
            
            if (endOffset) {
                fileDataPart.videoMetadata.endOffset = endOffset;
            }
        }

        parts.push(fileDataPart);

        // 添加文本提示
        parts.push({
            text: prompt
        });

        // 构建请求体
        const requestBody = {
            contents: [{
                parts: parts
            }]
        };

        console.log('发送YouTube视频分析请求到Gemini API...');

        // 发送请求到Gemini API
        const response = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            requestBody,
            {
                headers: {
                    'Content-Type': 'application/json'
                },
                timeout: 120000 // 2分钟超时
            }
        );

        console.log('YouTube视频分析完成');

        // 返回成功响应
        res.json({
            success: true,
            message: 'YouTube视频分析完成',
            data: {
                analysis: response.data,
                requestInfo: {
                    youtubeUrl: youtubeUrl,
                    model: model,
                    prompt: prompt,
                    startOffset: startOffset,
                    endOffset: endOffset
                }
            }
        });

    } catch (error) {
        console.error('YouTube视频分析失败:', error);

        // 处理不同类型的错误
        let errorMessage = 'YouTube视频分析失败';
        let statusCode = 500;

        if (error.response) {
            // API响应错误
            statusCode = error.response.status;
            errorMessage = error.response.data?.error?.message || error.response.data?.message || errorMessage;
            
            console.error('API错误响应:', {
                status: error.response.status,
                data: error.response.data
            });
        } else if (error.request) {
            // 网络错误
            errorMessage = '网络请求失败';
            console.error('网络错误:', error.message);
        } else {
            // 其他错误
            errorMessage = error.message;
            console.error('其他错误:', error.message);
        }

        res.status(statusCode).json({
            success: false,
            message: errorMessage,
            error: error.message,
            details: error.response?.data
        });
    }
});

/**
 * 使用已上传文件URI进行视频分析接口
 * POST /analyze-uploaded-video
 * 
 * 请求参数:
 * - fileUri: 通过upload-file接口获得的文件URI (必需)
 * - model: 模型名称 (必需)
 * - apiKey: Google API密钥 (必需)
 * - prompt: 分析提示词 (必需)
 * - startOffset: 开始时间偏移 (可选，格式: "1250s")
 * - endOffset: 结束时间偏移 (可选，格式: "1570s")
 * - fps: 自定义帧速率 (可选，默认1)
 * - mediaResolution: 媒体分辨率 (可选，"low"或"default")
 * - waitForProcessing: 是否等待文件处理完成 (可选，默认true)
 * - maxWaitTime: 最大等待时间(秒) (可选，默认180，范围10-600)
 */
app.post('/analyze-uploaded-video', async (req, res) => {
    try {
        const { 
            fileUri, 
            model, 
            apiKey, 
            prompt, 
            startOffset, 
            endOffset, 
            fps,
            mediaResolution,
            waitForProcessing = true,
            maxWaitTime = 180
        } = req.body;

        // 验证和调整 maxWaitTime 参数
        let maxWaitTimeSeconds = parseInt(maxWaitTime) || 180;
        if (maxWaitTimeSeconds < 10) {
            console.log(`⚠️ maxWaitTime 太小 (${maxWaitTimeSeconds}s)，调整为最小值 10s`);
            maxWaitTimeSeconds = 10;
        } else if (maxWaitTimeSeconds > 600) {
            console.log(`⚠️ maxWaitTime 太大 (${maxWaitTimeSeconds}s)，调整为最大值 600s`);
            maxWaitTimeSeconds = 600;
        }
        
        const maxRetries = Math.floor(maxWaitTimeSeconds / 2); // 每2秒检查一次

        // 验证必需参数
        if (!fileUri) {
            return res.status(400).json({
                success: false,
                message: '请提供文件URI',
                error: 'File URI is required'
            });
        }

        if (!model) {
            return res.status(400).json({
                success: false,
                message: '请提供模型名称',
                error: 'Model name is required'
            });
        }

        if (!apiKey) {
            return res.status(400).json({
                success: false,
                message: '请提供API密钥',
                error: 'API key is required'
            });
        }

        if (!prompt) {
            return res.status(400).json({
                success: false,
                message: '请提供分析提示词',
                error: 'Prompt is required'
            });
        }

        console.log('开始分析已上传的视频文件:', {
            fileUri: fileUri,
            model: model,
            prompt: prompt.substring(0, 100) + '...',
            startOffset: startOffset,
            endOffset: endOffset,
            fps: fps,
            mediaResolution: mediaResolution,
            waitForProcessing: waitForProcessing
        });

        // 从URI中提取文件ID
        const fileId = fileUri.split('/').pop();
        
        // 如果启用等待处理，先检查文件状态
        if (waitForProcessing) {
            console.log('检查文件处理状态...');
            console.log('文件URI:', fileUri);
            console.log('提取的文件ID:', fileId);
            
            let fileReady = false;
            let retryCount = 0;

            while (!fileReady && retryCount < maxRetries) {
                try {
                    const fileStatusResponse = await axios.get(
                        `https://generativelanguage.googleapis.com/v1beta/files/${fileId}?key=${apiKey}`
                    );
                    
                    const fileState = fileStatusResponse.data.state;
                    console.log(`文件处理状态: ${fileState} (${retryCount + 1}/${maxRetries})`);
                    
                    if (fileState === 'ACTIVE') {
                        fileReady = true;
                        console.log('✅ 文件处理完成，可以开始分析');
                    } else if (fileState === 'FAILED') {
                        throw new Error('文件处理失败');
                    } else if (fileState === 'PROCESSING') {
                        console.log('⏳ 文件还在处理中，等待2秒后重试...');
                        await new Promise(resolve => setTimeout(resolve, 2000));
                        retryCount++;
                    } else {
                        console.log(`⚠️ 未知文件状态: ${fileState}，等待2秒后重试...`);
                        await new Promise(resolve => setTimeout(resolve, 2000));
                        retryCount++;
                    }
                } catch (statusError) {
                    console.error('检查文件状态时出错:', statusError.response?.status, statusError.response?.data?.error?.message);
                    
                    // 如果是地理位置限制错误，跳过状态检查直接尝试分析
                    if (statusError.response?.status === 400 && 
                        statusError.response?.data?.error?.message?.includes('User location is not supported')) {
                        console.log('⚠️ 检测到地理位置限制，跳过状态检查，直接尝试分析...');
                        fileReady = true;
                        break;
                    }
                    
                    // 如果是404错误，可能是API路径问题，直接尝试分析
                    if (statusError.response?.status === 404) {
                        console.log('⚠️ 检测到404错误，可能文件已准备就绪，直接尝试分析...');
                        fileReady = true;
                        break;
                    }
                    
                    retryCount++;
                    await new Promise(resolve => setTimeout(resolve, 2000));
                }
            }

            if (!fileReady && retryCount >= maxRetries) {
                return res.status(408).json({
                    success: false,
                    message: '文件处理超时，请稍后再试',
                    error: 'File processing timeout',
                    suggestion: `您可以设置 waitForProcessing: false 跳过等待直接尝试分析，或增加 maxWaitTime 参数（当前：${maxWaitTimeSeconds}s）`
                });
            }
            
            console.log(`✅ 文件状态检查完成 - 等待${maxWaitTimeSeconds}s，重试${retryCount}次`);
        } else {
            console.log('🔄 跳过文件状态检查，直接进行分析...');
        }

        // ================ 阶段5: 构建分析请求 ================
        const buildRequestStartTime = Date.now();
        console.log('🔄 阶段5开始: 构建分析请求...');

        // 构建分析请求内容
        const parts = [];

        // 添加文件数据部分
        const fileDataPart = {
            fileData: {
                fileUri: fileUri,
                mimeType: "video/mp4" // 根据实际文件类型调整
            }
        };

        // 如果有时间偏移或帧速率设置，添加视频元数据
        if (startOffset || endOffset || fps) {
            fileDataPart.videoMetadata = {};
            
            if (startOffset) {
                fileDataPart.videoMetadata.startOffset = startOffset;
            }
            
            if (endOffset) {
                fileDataPart.videoMetadata.endOffset = endOffset;
            }
            
            if (fps) {
                fileDataPart.videoMetadata.fps = parseInt(fps);
            }
        }

        parts.push(fileDataPart);

        // 添加文本提示
        parts.push({
            text: prompt
        });

        // 构建请求体
        const requestBody = {
            contents: [{
                parts: parts
            }]
        };

        // 如果设置了媒体分辨率，添加到生成配置中
        if (mediaResolution === 'low') {
            requestBody.generationConfig = {
                mediaResolution: 'MEDIA_RESOLUTION_LOW'
            };
        }

        timings.buildRequest = Date.now() - buildRequestStartTime;
        console.log(`✅ 阶段5完成: 构建分析请求 - ${timings.buildRequest}ms`);

        // ================ 阶段6: 发送分析请求 ================
        const analysisStartTime = Date.now();
        console.log('🔄 阶段6开始: 发送视频分析请求到Gemini API...');

        const analysisResponse = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            requestBody,
            {
                headers: {
                    'Content-Type': 'application/json'
                },
                timeout: 120000 // 2分钟超时
            }
        );

        timings.analysis = Date.now() - analysisStartTime;
        console.log(`✅ 阶段6完成: 视频分析 - ${timings.analysis}ms`);

        // ================ 阶段7: 清理和响应 ================
        const cleanupStartTime = Date.now();
        console.log('🔄 阶段7开始: 清理临时文件和准备响应...');

        // 清理临时文件
        fs.unlinkSync(uploadedFile.path);

        timings.cleanup = Date.now() - cleanupStartTime;
        timings.total = Date.now() - totalStartTime;

        console.log(`✅ 阶段7完成: 清理和响应 - ${timings.cleanup}ms`);
        console.log('🎉 一体化上传和分析流程完成');
        
        // 打印详细耗时统计
        console.log('📊 详细耗时统计:');
        console.log(`  └─ 文件预处理: ${timings.preprocessing}ms`);
        console.log(`  └─ 创建上传会话: ${timings.createSession}ms`);
        console.log(`  └─ 上传文件内容: ${timings.upload}ms`);
        console.log(`  └─ 文件处理等待: ${timings.processing}ms`);
        console.log(`     └─ 状态检查时间: ${timings.statusChecks}ms`);
        console.log(`  └─ 构建分析请求: ${timings.buildRequest}ms`);
        console.log(`  └─ 视频分析: ${timings.analysis}ms`);
        console.log(`  └─ 清理和响应: ${timings.cleanup}ms`);
        console.log(`  🎯 总耗时: ${timings.total}ms (${(timings.total / 1000).toFixed(2)}秒)`);

        // 返回成功响应
        res.json({
            success: true,
            message: '文件上传和视频分析完成',
            data: {
                uploadInfo: {
                    file: uploadResponse.data,
                    originalName: uploadedFile.originalname,
                    displayName: fileName,
                    mimeType: mimeType,
                    size: numBytes,
                    fileUri: fileUri,
                    fileId: fileId
                },
                analysis: analysisResponse.data,
                requestInfo: {
                    model: model,
                    prompt: prompt,
                    startOffset: startOffset,
                    endOffset: endOffset,
                    fps: fps,
                    mediaResolution: mediaResolution,
                    waitForProcessing: shouldWaitForProcessing,
                    maxWaitTime: maxWaitTimeSeconds
                },
                performance: {
                    timings: timings,
                    breakdown: {
                        preprocessing: `${timings.preprocessing}ms`,
                        createSession: `${timings.createSession}ms`,
                        upload: `${timings.upload}ms`,
                        processing: `${timings.processing}ms`,
                        statusChecks: `${timings.statusChecks}ms`,
                        buildRequest: `${timings.buildRequest}ms`,
                        analysis: `${timings.analysis}ms`,
                        cleanup: `${timings.cleanup}ms`,
                        total: `${timings.total}ms (${(timings.total / 1000).toFixed(2)}s)`
                    },
                    summary: {
                        fastestStage: Object.keys(timings).reduce((a, b) => timings[a] < timings[b] ? a : b),
                        slowestStage: Object.keys(timings).reduce((a, b) => timings[a] > timings[b] ? a : b),
                        uploadPhase: timings.preprocessing + timings.createSession + timings.upload,
                        processingPhase: timings.processing,
                        analysisPhase: timings.buildRequest + timings.analysis,
                        overhead: timings.cleanup
                    }
                }
            }
        });

    } catch (error) {
        const errorTime = Date.now() - totalStartTime;
        console.error('一体化上传和分析失败:', error);
        console.log(`❌ 失败时总耗时: ${errorTime}ms`);

        // 清理临时文件
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }

        // 处理不同类型的错误
        let errorMessage = '一体化上传和分析失败';
        let statusCode = 500;

        if (error.response) {
            // API响应错误
            statusCode = error.response.status;
            errorMessage = error.response.data?.error?.message || error.response.data?.message || errorMessage;
            
            console.error('API错误响应:', {
                status: error.response.status,
                data: error.response.data
            });
        } else if (error.request) {
            // 网络错误
            errorMessage = '网络请求失败';
            console.error('网络错误:', error.message);
        } else {
            // 其他错误
            errorMessage = error.message;
            console.error('其他错误:', error.message);
        }

        res.status(statusCode).json({
            success: false,
            message: errorMessage,
            error: error.message,
            details: error.response?.data,
            performance: {
                timings: timings,
                failedAt: errorTime,
                message: `请求在 ${errorTime}ms 后失败`
            },
            suggestion: errorMessage.includes('文件处理超时') ? 
                '您可以设置 waitForProcessing=false 跳过等待直接尝试分析，或增加 maxWaitTime 参数' : undefined
        });
    }
});

/**
 * 上传文件并自动进行视频分析的一体化接口
 * POST /upload-and-analyze
 * 
 * 请求参数:
 * - file: 上传的文件 (multipart/form-data)
 * - model: 模型名称 (form field)
 * - apiKey: Google API密钥 (form field)
 * - prompt: 分析提示词 (form field)
 * - displayName: 文件显示名称 (form field, 可选)
 * - startOffset: 开始时间偏移 (form field, 可选，格式: "1250s")
 * - endOffset: 结束时间偏移 (form field, 可选，格式: "1570s")
 * - fps: 自定义帧速率 (form field, 可选，默认1)
 * - mediaResolution: 媒体分辨率 (form field, 可选，"low"或"default")
 * - waitForProcessing: 是否等待文件处理完成 (form field, 可选，默认true)
 * - maxWaitTime: 最大等待时间(秒) (form field, 可选，默认180，范围10-600)
 * 
 * maxWaitTime 推荐设置：
 * - 小文件(<10MB): 60-120秒
 * - 中等文件(10-50MB): 120-300秒
 * - 大文件(>50MB): 300-600秒
 * - 视频文件通常需要更长处理时间
 */
app.post('/upload-and-analyze', upload.single('file'), async (req, res) => {
    // 记录总开始时间
    const totalStartTime = Date.now();
    const timings = {};
    
    try {
        const { 
            model, 
            apiKey, 
            prompt,
            displayName, 
            startOffset, 
            endOffset, 
            fps,
            mediaResolution,
            waitForProcessing = 'true',
            maxWaitTime = '180'
        } = req.body;
        const uploadedFile = req.file;

        // 转换字符串参数为布尔值和数字
        const shouldWaitForProcessing = waitForProcessing === 'true';
        let maxWaitTimeSeconds = parseInt(maxWaitTime) || 180;
        
        // 验证和调整 maxWaitTime 参数
        if (maxWaitTimeSeconds < 10) {
            console.log(`⚠️ maxWaitTime 太小 (${maxWaitTimeSeconds}s)，调整为最小值 10s`);
            maxWaitTimeSeconds = 10;
        } else if (maxWaitTimeSeconds > 600) {
            console.log(`⚠️ maxWaitTime 太大 (${maxWaitTimeSeconds}s)，调整为最大值 600s`);
            maxWaitTimeSeconds = 600;
        }
        
        const maxRetries = Math.floor(maxWaitTimeSeconds / 2); // 每2秒检查一次

        // 验证必需参数
        if (!uploadedFile) {
            return res.status(400).json({
                success: false,
                message: '请上传文件',
                error: 'No file uploaded'
            });
        }

        if (!model) {
            return res.status(400).json({
                success: false,
                message: '请提供模型名称',
                error: 'Model name is required'
            });
        }

        if (!apiKey) {
            return res.status(400).json({
                success: false,
                message: '请提供API密钥',
                error: 'API key is required'
            });
        }

        if (!prompt) {
            return res.status(400).json({
                success: false,
                message: '请提供分析提示词',
                error: 'Prompt is required'
            });
        }

        // 基于文件大小提供智能等待时间建议
        const fileSizeMB = uploadedFile.size / (1024 * 1024);
        let recommendedWaitTime;
        if (fileSizeMB < 10) {
            recommendedWaitTime = 120;
        } else if (fileSizeMB < 50) {
            recommendedWaitTime = 300;
        } else {
            recommendedWaitTime = 600;
        }
        
        if (maxWaitTime === '180' && fileSizeMB > 20) {
            console.log(`💡 建议：文件大小为 ${fileSizeMB.toFixed(1)}MB，推荐设置 maxWaitTime=${recommendedWaitTime}s`);
        }

        console.log('开始一体化上传和分析流程:', {
            originalName: uploadedFile.originalname,
            mimeType: uploadedFile.mimetype,
            size: uploadedFile.size,
            sizeMB: fileSizeMB.toFixed(1) + 'MB',
            model: model,
            prompt: prompt.substring(0, 100) + '...',
            waitForProcessing: shouldWaitForProcessing,
            maxWaitTime: maxWaitTimeSeconds,
            recommendedWaitTime: recommendedWaitTime
        });

        // ================ 阶段1: 文件预处理 ================
        const preprocessStartTime = Date.now();
        console.log('🔄 阶段1开始: 文件预处理...');
        
        const fileBuffer = fs.readFileSync(uploadedFile.path);
        const fileName = displayName || uploadedFile.originalname;
        const numBytes = uploadedFile.size;
        
        // 修正MIME类型检测
        let mimeType = uploadedFile.mimetype;
        if (mimeType === 'application/octet-stream' || !mimeType) {
            // 根据文件扩展名推断MIME类型
            const ext = path.extname(fileName).toLowerCase();
            const mimeMap = {
                '.mp4': 'video/mp4',
                '.avi': 'video/avi',
                '.mov': 'video/mov',
                '.wmv': 'video/wmv',
                '.webm': 'video/webm',
                '.flv': 'video/x-flv',
                '.3gp': 'video/3gpp',
                '.mkv': 'video/x-matroska',
                '.m4v': 'video/mp4',
                '.mpg': 'video/mpeg',
                '.mpeg': 'video/mpeg',
                '.jpg': 'image/jpeg',
                '.jpeg': 'image/jpeg',
                '.png': 'image/png',
                '.gif': 'image/gif',
                '.bmp': 'image/bmp',
                '.webp': 'image/webp',
                '.pdf': 'application/pdf',
                '.txt': 'text/plain',
                '.doc': 'application/msword',
                '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            };
            
            if (mimeMap[ext]) {
                mimeType = mimeMap[ext];
                console.log(`MIME类型从 ${uploadedFile.mimetype} 修正为 ${mimeType}`);
            }
        }
        
        console.log('文件信息:', {
            originalName: fileName,
            size: numBytes,
            detectedMimeType: uploadedFile.mimetype,
            finalMimeType: mimeType
        });

        timings.preprocessing = Date.now() - preprocessStartTime;
        console.log(`✅ 阶段1完成: 文件预处理 - ${timings.preprocessing}ms`);

        // ================ 阶段2: 创建上传会话 ================
        const sessionStartTime = Date.now();
        console.log('🔄 阶段2开始: 创建上传会话...');

        const initialResponse = await axios.post(
            `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${apiKey}`,
            {
                file: {
                    display_name: fileName
                }
            },
            {
                headers: {
                    'X-Goog-Upload-Protocol': 'resumable',
                    'X-Goog-Upload-Command': 'start',
                    'X-Goog-Upload-Header-Content-Length': numBytes.toString(),
                    'X-Goog-Upload-Header-Content-Type': mimeType,
                    'Content-Type': 'application/json'
                }
            }
        );

        const uploadUrl = initialResponse.headers['x-goog-upload-url'];
        
        if (!uploadUrl) {
            throw new Error('未能获取上传URL');
        }

        timings.createSession = Date.now() - sessionStartTime;
        console.log(`✅ 阶段2完成: 创建上传会话 - ${timings.createSession}ms`);

        // ================ 阶段3: 上传文件内容 ================
        const uploadStartTime = Date.now();
        console.log('🔄 阶段3开始: 上传文件内容...');

        const uploadResponse = await axios.put(uploadUrl, fileBuffer, {
            headers: {
                'Content-Length': numBytes.toString(),
                'X-Goog-Upload-Offset': '0',
                'X-Goog-Upload-Command': 'upload, finalize'
            }
        });

        console.log('文件上传成功，获得URI:', uploadResponse.data.file.uri);

        const fileUri = uploadResponse.data.file.uri;
        const fileId = uploadResponse.data.file.name;
        
        // 提取正确的文件ID（去除 "files/" 前缀）
        const actualFileId = fileId.startsWith('files/') ? fileId.substring(6) : fileId;
        console.log('文件ID信息:', { 
            fullName: fileId, 
            actualId: actualFileId,
            uri: fileUri 
        });

        timings.upload = Date.now() - uploadStartTime;
        console.log(`✅ 阶段3完成: 上传文件内容 - ${timings.upload}ms`);

        // ================ 阶段4: 等待文件处理（可选） ================
        let processingStartTime = Date.now();
        if (shouldWaitForProcessing) {
            console.log(`🔄 阶段4开始: 等待文件处理完成（最多等待${maxWaitTimeSeconds}秒）...`);
            
            let fileReady = false;
            let retryCount = 0;
            let statusCheckTime = 0;

            while (!fileReady && retryCount < maxRetries) {
                const checkStartTime = Date.now();
                try {
                    // 使用正确的文件ID进行状态检查
                    const fileStatusResponse = await axios.get(
                        `https://generativelanguage.googleapis.com/v1beta/${fileId}?key=${apiKey}`
                    );
                    
                    const fileState = fileStatusResponse.data.state;
                    console.log(`文件处理状态: ${fileState} (${retryCount + 1}/${maxRetries})`);
                    
                    if (fileState === 'ACTIVE') {
                        fileReady = true;
                        console.log('✅ 文件处理完成，可以开始分析');
                    } else if (fileState === 'FAILED') {
                        throw new Error('文件处理失败');
                    } else if (fileState === 'PROCESSING') {
                        console.log('⏳ 文件还在处理中，等待2秒后重试...');
                        await new Promise(resolve => setTimeout(resolve, 2000));
                        retryCount++;
                    } else {
                        console.log(`⚠️ 未知文件状态: ${fileState}，等待2秒后重试...`);
                        await new Promise(resolve => setTimeout(resolve, 2000));
                        retryCount++;
                    }
                } catch (statusError) {
                    console.error('检查文件状态时出错:', statusError.response?.status, statusError.response?.data?.error?.message);
                    
                    // 如果是地理位置限制错误，跳过状态检查直接尝试分析
                    if (statusError.response?.status === 400 && 
                        statusError.response?.data?.error?.message?.includes('User location is not supported')) {
                        console.log('⚠️ 检测到地理位置限制，跳过状态检查，直接尝试分析...');
                        fileReady = true;
                        break;
                    }
                    
                    // 如果是404错误，可能是API路径问题，直接尝试分析
                    if (statusError.response?.status === 404) {
                        console.log('⚠️ 检测到404错误，可能文件已准备就绪，直接尝试分析...');
                        fileReady = true;
                        break;
                    }
                    
                    retryCount++;
                    await new Promise(resolve => setTimeout(resolve, 2000));
                }
                statusCheckTime += Date.now() - checkStartTime;
            }

            if (!fileReady && retryCount >= maxRetries) {
                // 超时但不直接失败，而是尝试分析
                console.log('⚠️ 文件状态检查超时，尝试直接进行分析...');
            }
            
            timings.processing = Date.now() - processingStartTime;
            timings.statusChecks = statusCheckTime;
            console.log(`✅ 阶段4完成: 文件处理等待 - ${timings.processing}ms (其中状态检查: ${statusCheckTime}ms, 重试次数: ${retryCount})`);
        } else {
            console.log('🔄 阶段4: 跳过文件状态检查，直接进行分析...');
            timings.processing = 0;
            timings.statusChecks = 0;
        }

        // ================ 阶段5: 构建分析请求 ================
        const buildRequestStartTime = Date.now();
        console.log('🔄 阶段5开始: 构建分析请求...');

        // 构建分析请求内容
        const parts = [];

        // 添加文件数据部分
        const fileDataPart = {
            fileData: {
                fileUri: fileUri,
                mimeType: mimeType
            }
        };

        // 如果有时间偏移或帧速率设置，添加视频元数据
        if (startOffset || endOffset || fps) {
            fileDataPart.videoMetadata = {};
            
            if (startOffset) {
                fileDataPart.videoMetadata.startOffset = startOffset;
            }
            
            if (endOffset) {
                fileDataPart.videoMetadata.endOffset = endOffset;
            }
            
            if (fps) {
                fileDataPart.videoMetadata.fps = parseInt(fps);
            }
        }

        parts.push(fileDataPart);

        // 添加文本提示
        parts.push({
            text: prompt
        });

        // 构建请求体
        const requestBody = {
            contents: [{
                parts: parts
            }]
        };

        // 注意：gemini-1.5-flash模型不支持mediaResolution参数，所以不添加generationConfig
        // if (mediaResolution === 'low') {
        //     requestBody.generationConfig = {
        //         mediaResolution: 'MEDIA_RESOLUTION_LOW'
        //     };
        // }

        console.log('发送视频分析请求到Gemini API...');

        // ================ 阶段6: 发送分析请求 ================
        const analysisStartTime = Date.now();
        console.log('🔄 阶段6开始: 发送视频分析请求到Gemini API...');

        const analysisResponse = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            requestBody,
            {
                headers: {
                    'Content-Type': 'application/json'
                },
                timeout: 120000 // 2分钟超时
            }
        );

        timings.analysis = Date.now() - analysisStartTime;
        console.log(`✅ 阶段6完成: 视频分析 - ${timings.analysis}ms`);

        // ================ 阶段7: 清理和响应 ================
        const cleanupStartTime = Date.now();
        console.log('🔄 阶段7开始: 清理临时文件和准备响应...');

        // 清理临时文件
        fs.unlinkSync(uploadedFile.path);

        timings.cleanup = Date.now() - cleanupStartTime;
        timings.total = Date.now() - totalStartTime;

        console.log(`✅ 阶段7完成: 清理和响应 - ${timings.cleanup}ms`);
        console.log('🎉 一体化上传和分析流程完成');
        
        // 打印详细耗时统计
        console.log('📊 详细耗时统计:');
        console.log(`  └─ 文件预处理: ${timings.preprocessing}ms`);
        console.log(`  └─ 创建上传会话: ${timings.createSession}ms`);
        console.log(`  └─ 上传文件内容: ${timings.upload}ms`);
        console.log(`  └─ 文件处理等待: ${timings.processing}ms`);
        console.log(`     └─ 状态检查时间: ${timings.statusChecks}ms`);
        console.log(`  └─ 构建分析请求: ${timings.buildRequest}ms`);
        console.log(`  └─ 视频分析: ${timings.analysis}ms`);
        console.log(`  └─ 清理和响应: ${timings.cleanup}ms`);
        console.log(`  🎯 总耗时: ${timings.total}ms (${(timings.total / 1000).toFixed(2)}秒)`);

        // 返回成功响应
        res.json({
            success: true,
            message: '文件上传和视频分析完成',
            data: {
                uploadInfo: {
                    file: uploadResponse.data,
                    originalName: uploadedFile.originalname,
                    displayName: fileName,
                    mimeType: mimeType,
                    size: numBytes,
                    fileUri: fileUri,
                    fileId: fileId
                },
                analysis: analysisResponse.data,
                requestInfo: {
                    model: model,
                    prompt: prompt,
                    startOffset: startOffset,
                    endOffset: endOffset,
                    fps: fps,
                    mediaResolution: mediaResolution,
                    waitForProcessing: shouldWaitForProcessing,
                    maxWaitTime: maxWaitTimeSeconds
                },
                performance: {
                    timings: timings,
                    breakdown: {
                        preprocessing: `${timings.preprocessing}ms`,
                        createSession: `${timings.createSession}ms`,
                        upload: `${timings.upload}ms`,
                        processing: `${timings.processing}ms`,
                        statusChecks: `${timings.statusChecks}ms`,
                        buildRequest: `${timings.buildRequest}ms`,
                        analysis: `${timings.analysis}ms`,
                        cleanup: `${timings.cleanup}ms`,
                        total: `${timings.total}ms (${(timings.total / 1000).toFixed(2)}s)`
                    },
                    summary: {
                        fastestStage: Object.keys(timings).reduce((a, b) => timings[a] < timings[b] ? a : b),
                        slowestStage: Object.keys(timings).reduce((a, b) => timings[a] > timings[b] ? a : b),
                        uploadPhase: timings.preprocessing + timings.createSession + timings.upload,
                        processingPhase: timings.processing,
                        analysisPhase: timings.buildRequest + timings.analysis,
                        overhead: timings.cleanup
                    }
                }
            }
        });

    } catch (error) {
        const errorTime = Date.now() - totalStartTime;
        console.error('一体化上传和分析失败:', error);
        console.log(`❌ 失败时总耗时: ${errorTime}ms`);

        // 清理临时文件
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }

        // 处理不同类型的错误
        let errorMessage = '一体化上传和分析失败';
        let statusCode = 500;

        if (error.response) {
            // API响应错误
            statusCode = error.response.status;
            errorMessage = error.response.data?.error?.message || error.response.data?.message || errorMessage;
            
            console.error('API错误响应:', {
                status: error.response.status,
                data: error.response.data
            });
        } else if (error.request) {
            // 网络错误
            errorMessage = '网络请求失败';
            console.error('网络错误:', error.message);
        } else {
            // 其他错误
            errorMessage = error.message;
            console.error('其他错误:', error.message);
        }

        res.status(statusCode).json({
            success: false,
            message: errorMessage,
            error: error.message,
            details: error.response?.data,
            performance: {
                timings: timings,
                failedAt: errorTime,
                message: `请求在 ${errorTime}ms 后失败`
            },
            suggestion: errorMessage.includes('文件处理超时') ? 
                '您可以设置 waitForProcessing=false 跳过等待直接尝试分析，或增加 maxWaitTime 参数' : undefined
        });
    }
});

/**
 * 健康检查接口
 */
app.get('/health', (req, res) => {
    res.json({
        success: true,
        message: 'Google Gemini文件上传服务运行正常',
        service: 'file-upload-service',
        port: PORT,
        timestamp: new Date().toISOString()
    });
});

/**
 * 获取服务信息
 */
app.get('/info', (req, res) => {
    res.json({
        success: true,
        service: {
            name: 'Google Gemini文件上传与视频理解服务',
            version: '5.0.0',
            port: PORT,
            endpoints: {
                'POST /upload-file': '上传文件到Google Gemini API',
                'POST /analyze-video': '分析已上传的视频文件内容',
                'POST /analyze-youtube': '分析YouTube视频内容',
                'POST /analyze-uploaded-video': '使用已上传文件URI进行视频分析',
                'POST /upload-and-analyze': '上传文件并自动进行视频分析（一体化）',
                'POST /analyze-social-video': '解析并分析多平台视频内容（推荐）',
                'POST /parse-social-videos-batch': '批量解析多平台视频URL（仅解析）',
                'POST /analyze-douyin': '解析并分析抖音视频内容（已废弃）',
                'POST /parse-douyin-batch': '批量解析抖音视频URL（已废弃）',
                'GET /health': '健康检查',
                'GET /info': '服务信息'
            },
            workflowExamples: {
                'scenario1': {
                    description: '分步操作：先上传文件，再分析',
                    steps: [
                        '1. POST /upload-file - 上传视频文件',
                        '2. POST /analyze-uploaded-video - 使用返回的URI进行分析'
                    ]
                },
                'scenario2': {
                    description: '一步到位：上传并自动分析',
                    steps: [
                        '1. POST /upload-and-analyze - 直接上传文件并自动分析'
                    ]
                },
                'scenario3': {
                    description: 'YouTube视频分析',
                    steps: [
                        '1. POST /analyze-youtube - 直接分析YouTube视频'
                    ]
                },
                'scenario4': {
                    description: '多平台视频分析（推荐）',
                    steps: [
                        '1. POST /analyze-social-video - 解析多平台链接并分析视频内容'
                    ]
                },
                'scenario5': {
                    description: '批量多平台视频解析',
                    steps: [
                        '1. POST /parse-social-videos-batch - 批量解析多平台视频获取真实URL'
                    ]
                }
            },
            supportedFileTypes: [
                'image/*',
                'audio/*',
                'video/*',
                'text/*',
                'application/pdf'
            ],
            supportedVideoFormats: [
                'video/mp4',
                'video/mpeg',
                'video/mov',
                'video/avi',
                'video/x-flv',
                'video/mpg',
                'video/webm',
                'video/wmv',
                'video/3gpp'
            ],
            supportedPlatforms: [
                'YouTube视频（直接URL）',
                '抖音视频（分享链接）',
                '小红书视频（分享链接）',
                '本地文件上传',
                '已上传文件URI'
            ],
            videoAnalysisFeatures: [
                '视频内容描述和分析',
                '视频问答',
                '时间戳定位',
                '自定义帧速率采样',
                '时间段分析',
                'YouTube视频直接分析',
                '多平台视频解析和分析（抖音、小红书等）',
                '批量多平台视频解析',
                '已上传文件URI复用分析',
                '一体化上传和分析流程',
                '智能轮询等待文件处理完成',
                '可配置等待时间（10-600秒）',
                '基于文件大小的智能推荐'
            ],
            socialVideoFeatures: {
                description: '多平台视频解析和分析功能',
                supportedPlatforms: ['douyin', 'xiaohongshu'],
                capabilities: [
                    '自动解析多平台分享链接',
                    '获取真实视频URL',
                    '支持视频内容分析',
                    '批量解析功能',
                    '智能降级处理（解析失败时直接尝试原URL）',
                    '多重认证机制',
                    '平台特定优化'
                ],
                limitations: [
                    '依赖第三方解析服务',
                    '可能受到平台反爬虫限制',
                    '批量解析限制10个视频',
                    '解析服务可能不稳定'
                ],
                troubleshooting: {
                    'parseError': '第三方解析服务暂时不可用，会自动尝试原URL',
                    'networkError': '网络连接问题，检查网络状态',
                    'rateLimited': '请求过于频繁，批量解析会自动添加延迟',
                    'platformError': '不支持的平台类型，请检查platform参数'
                }
            },
            maxFileSize: '100MB',
            maxVideoLength: '2小时（默认分辨率）/ 6小时（低分辨率）',
            supportedModels: [
                'gemini-2.0-flash',
                'gemini-2.5-flash',
                'gemini-1.5-pro'
            ],
            performanceOptimizations: {
                'maxWaitTime参数': {
                    description: '控制文件处理等待时间',
                    default: '180秒',
                    range: '10-600秒',
                    recommendations: {
                        '小文件(<10MB)': '60-120秒',
                        '中等文件(10-50MB)': '120-300秒',
                        '大文件(>50MB)': '300-600秒'
                    }
                },
                'waitForProcessing参数': {
                    description: '是否等待文件处理完成',
                    options: {
                        'true': '等待文件处理完成（推荐）',
                        'false': '立即尝试分析（可能需要重试）'
                    }
                }
            }
        }
    });
});

/**
 * 抖音视频解析和分析接口
 * POST /analyze-douyin
 * 
 * 请求参数:
 * - douyinUrl: 抖音视频分享链接 (必需)
 * - model: 模型名称 (必需)
 * - apiKey: Google API密钥 (必需)
 * - prompt: 分析提示词 (必需)
 * - startOffset: 开始时间偏移 (可选，格式: "1250s")
 * - endOffset: 结束时间偏移 (可选，格式: "1570s")
 * - fps: 自定义帧速率 (可选，默认1)
 * - mediaResolution: 媒体分辨率 (可选，"low"或"default")
 * - parseParams: 解析参数 (可选，用于第三方解析服务)
 */
app.post('/analyze-douyin', async (req, res) => {
    try {
        const { 
            douyinUrl, 
            model, 
            apiKey, 
            prompt, 
            startOffset, 
            endOffset, 
            fps,
            mediaResolution,
            parseParams,
            token  // 新增token参数
        } = req.body;

        // 验证必需参数
        if (!douyinUrl) {
            return res.status(400).json({
                success: false,
                message: '请提供抖音视频URL',
                error: 'Douyin URL is required'
            });
        }

        if (!model) {
            return res.status(400).json({
                success: false,
                message: '请提供模型名称',
                error: 'Model name is required'
            });
        }

        if (!apiKey) {
            return res.status(400).json({
                success: false,
                message: '请提供API密钥',
                error: 'API key is required'
            });
        }

        if (!prompt) {
            return res.status(400).json({
                success: false,
                message: '请提供分析提示词',
                error: 'Prompt is required'
            });
        }

        // 使用用户提供的token，如果没有则使用默认值
        const authToken = token || "f0515f1d146df58208898174589f9324";

        console.log('开始抖音视频解析和分析:', {
            douyinUrl: douyinUrl,
            model: model,
            prompt: prompt.substring(0, 100) + '...',
            startOffset: startOffset,
            endOffset: endOffset,
            fps: fps,
            mediaResolution: mediaResolution,
            token: authToken.substring(0, 8) + '...' // 只显示前8位用于日志
        });

        // 第一步：解析抖音视频获取真实视频URL
        console.log('正在解析抖音视频URL...');
        
        // 构建解析请求 - 尝试多种认证方式
        const parseRequestBody = {
            url: douyinUrl,
            platform: "douyin",
            params: parseParams || "c4ddda703dbe412f62ea1447b1a6259213a3ee0b3828b72a204c0b4a719d335e"
        };

        // 第一种认证方式：带token和完整cookie
        const parseHeadersWithAuth = {
            'accept': 'application/json, text/javascript, */*; q=0.01',
            'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'authorization': authToken,  // 使用用户提供的token
            'content-type': 'application/json',
            'cookie': 'Hm_lvt_057901c4864e18220f403e79d3fc537c=1749479896; HMACCOUNT=812EE292BC076DAB; _s_prefix=082842284eae0b09441b8b67d0c96114; Hm_lpvt_057901c4864e18220f403e79d3fc537c=1749492853; buvid2=ea0202c0b30a49fca1a43cc8f2fc6125',
            'origin': 'https://www.xiazaitool.com',
            'priority': 'u=1, i',
            'referer': 'https://www.xiazaitool.com/dy',
            'sec-ch-ua': '"Google Chrome";v="135", "Not-A.Brand";v="8", "Chromium";v="135"',
            'sec-ch-ua-mobile': '?0',
            'sec-ch-ua-platform': '"macOS"',
            'sec-fetch-dest': 'empty',
            'sec-fetch-mode': 'cors',
            'sec-fetch-site': 'same-origin',
            'timestamg': Date.now().toString(),
            'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
            'x-requested-with': 'XMLHttpRequest'
        };

        // 第二种认证方式：不带token和cookie
        const parseHeadersNoAuth = {
            'accept': 'application/json, text/javascript, */*; q=0.01',
            'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'authorization': 'null',
            'content-type': 'application/json',
            'origin': 'https://www.xiazaitool.com',
            'referer': 'https://www.xiazaitool.com/dy',
            'priority': 'u=1, i',
            'sec-ch-ua': '"Google Chrome";v="135", "Not-A.Brand";v="8", "Chromium";v="135"',
            'sec-ch-ua-mobile': '?0',
            'sec-ch-ua-platform': '"macOS"',
            'sec-fetch-dest': 'empty',
            'sec-fetch-mode': 'cors',
            'sec-fetch-site': 'same-origin',
            'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
            'x-requested-with': 'XMLHttpRequest'
        };

        let videoUrl = null;
        let parseResult = null;
        let authMethod = 'unknown';

        try {
            // 首先尝试带token的请求
            console.log('尝试使用认证token进行解析...');
            const parseRequestBodyWithToken = {
                token: authToken,  // 使用用户提供的token
                ...parseRequestBody
            };

            try {
                const parseResponse = await axios.post(
                    'https://www.xiazaitool.com/video/parseVideoUrl',
                    parseRequestBodyWithToken,
                    {
                        headers: parseHeadersWithAuth,
                        timeout: 30000
                    }
                );

                parseResult = parseResponse.data;
                authMethod = 'with-token';
                console.log('使用token认证成功');

                if (parseResult.success && parseResult.data && parseResult.data.voideDeatilVoList) {
                    const videoDetails = parseResult.data.voideDeatilVoList;
                    if (videoDetails.length > 0 && videoDetails[0].url) {
                        videoUrl = videoDetails[0].url;
                        console.log('成功获取视频URL:', videoUrl);
                    }
                }
            } catch (authError) {
                console.log('token认证失败，尝试无认证方式...');
                
                // 如果带token的请求失败，尝试不带token的请求
                const parseResponse = await axios.post(
                    'https://www.xiazaitool.com/video/parseVideoUrl',
                    parseRequestBody,
                    {
                        headers: parseHeadersNoAuth,
                        timeout: 30000
                    }
                );

                parseResult = parseResponse.data;
                authMethod = 'no-auth';
                console.log('无认证方式成功');

                if (parseResult.success && parseResult.data && parseResult.data.voideDeatilVoList) {
                    const videoDetails = parseResult.data.voideDeatilVoList;
                    if (videoDetails.length > 0 && videoDetails[0].url) {
                        videoUrl = videoDetails[0].url;
                        console.log('成功获取视频URL:', videoUrl);
                    }
                }
            }

            if (!videoUrl) {
                throw new Error(parseResult?.message || '解析结果中未找到视频URL');
            }

        } catch (parseError) {
            console.error('抖音视频解析失败:', parseError);
            
            // 如果所有解析方式都失败，尝试直接使用原URL
            console.log('所有解析方式都失败，尝试直接使用原URL进行分析...');
            videoUrl = douyinUrl;
            authMethod = 'fallback';
        }

        // 第二步：使用解析得到的视频URL进行分析
        console.log('开始视频内容分析...');

        // 检查是否为抖音CDN URL，如果是则需要先下载再上传
        const isDouyinCDN = videoUrl.includes('douyinvod.com') || videoUrl.includes('douyin');
        let finalVideoUri = videoUrl;

        if (isDouyinCDN) {
            console.log('检测到抖音CDN URL，开始下载视频并上传到Google文件服务...');
            
            try {
                // 下载视频文件
                console.log('正在下载视频文件...');
                const videoResponse = await axios.get(videoUrl, {
                    responseType: 'arraybuffer',
                    timeout: 60000, // 1分钟下载超时
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
                        'Referer': 'https://www.douyin.com/'
                    }
                });

                const videoBuffer = Buffer.from(videoResponse.data);
                console.log(`视频下载完成，大小: ${videoBuffer.length} bytes`);

                // 上传到Google文件服务
                console.log('正在上传视频到Google文件服务...');
                
                // 第一步：创建可恢复上传会话
                const numBytes = videoBuffer.length;
                const mimeType = 'video/mp4';
                const fileName = `douyin_video_${Date.now()}.mp4`;

                const initialResponse = await axios.post(
                    `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${apiKey}`,
                    {
                        file: {
                            display_name: fileName
                        }
                    },
                    {
                        headers: {
                            'X-Goog-Upload-Protocol': 'resumable',
                            'X-Goog-Upload-Command': 'start',
                            'X-Goog-Upload-Header-Content-Length': numBytes.toString(),
                            'X-Goog-Upload-Header-Content-Type': mimeType,
                            'Content-Type': 'application/json'
                        }
                    }
                );

                // 从响应头中获取上传URL
                const uploadUrl = initialResponse.headers['x-goog-upload-url'];
                
                if (!uploadUrl) {
                    throw new Error('未能获取上传URL');
                }

                console.log('获取到上传URL，开始上传视频内容...');

                // 第二步：上传视频内容
                const uploadResponse = await axios.put(uploadUrl, videoBuffer, {
                    headers: {
                        'Content-Length': numBytes.toString(),
                        'X-Goog-Upload-Offset': '0',
                        'X-Goog-Upload-Command': 'upload, finalize'
                    }
                });

                finalVideoUri = uploadResponse.data.file.uri;
                console.log('视频上传成功，获得URI:', finalVideoUri);

                // 等待文件处理完成
                const fileId = uploadResponse.data.file.name;
                console.log('等待文件处理完成，文件ID:', fileId);
                
                // 检查文件状态，最多等待60秒
                let fileReady = false;
                let attempts = 0;
                const maxAttempts = 12; // 12次 * 5秒 = 60秒
                
                while (!fileReady && attempts < maxAttempts) {
                    try {
                        const fileStatusResponse = await axios.get(
                            `https://generativelanguage.googleapis.com/v1beta/${fileId}?key=${apiKey}`
                        );
                        
                        const fileState = fileStatusResponse.data.state;
                        console.log(`文件状态检查 (${attempts + 1}/${maxAttempts}):`, fileState);
                        
                        if (fileState === 'ACTIVE') {
                            fileReady = true;
                            console.log('文件已准备就绪，可以进行分析');
                        } else if (fileState === 'FAILED') {
                            throw new Error('文件处理失败');
                        } else {
                            // 文件还在处理中，等待5秒后重试
                            console.log('文件还在处理中，等待5秒后重试...');
                            await new Promise(resolve => setTimeout(resolve, 5000));
                        }
                    } catch (statusError) {
                        console.error('检查文件状态失败:', statusError.message);
                        await new Promise(resolve => setTimeout(resolve, 5000));
                    }
                    
                    attempts++;
                }
                
                if (!fileReady) {
                    console.warn('文件处理超时，但仍尝试进行分析...');
                }

            } catch (uploadError) {
                console.error('视频下载或上传失败:', uploadError);
                console.log('回退到直接使用原始URL...');
                finalVideoUri = videoUrl; // 回退到原始URL
            }
        }

        // 构建视频分析请求内容
        const parts = [];

        // 添加视频数据部分
        const fileDataPart = {
            fileData: {
                fileUri: finalVideoUri
            }
        };

        // 如果有时间偏移或帧速率设置，添加视频元数据
        if (startOffset || endOffset || fps) {
            fileDataPart.videoMetadata = {};
            
            if (startOffset) {
                fileDataPart.videoMetadata.startOffset = startOffset;
            }
            
            if (endOffset) {
                fileDataPart.videoMetadata.endOffset = endOffset;
            }
            
            if (fps) {
                fileDataPart.videoMetadata.fps = parseInt(fps);
            }
        }

        parts.push(fileDataPart);

        // 添加文本提示
        parts.push({
            text: prompt
        });

        // 构建请求体
        const requestBody = {
            contents: [{
                parts: parts
            }]
        };

        // 注意：gemini-1.5-flash模型不支持mediaResolution参数，所以不添加generationConfig
        // if (mediaResolution === 'low') {
        //     requestBody.generationConfig = {
        //         mediaResolution: 'MEDIA_RESOLUTION_LOW'
        //     };
        // }

        console.log('发送视频分析请求到Gemini API...');

        // 发送请求到Gemini API
        const response = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            requestBody,
            {
                headers: {
                    'Content-Type': 'application/json'
                },
                timeout: 120000 // 2分钟超时
            }
        );

        console.log('抖音视频分析完成');

        // 返回成功响应
        res.json({
            success: true,
            message: '抖音视频分析完成',
            data: {
                analysis: response.data,
                parseInfo: {
                    originalUrl: douyinUrl,
                    parsedVideoUrl: videoUrl,
                    finalVideoUri: finalVideoUri,
                    wasUploaded: isDouyinCDN,
                    parseResult: parseResult,
                    parseSuccess: parseResult ? parseResult.success : false,
                    authMethod: authMethod
                },
                requestInfo: {
                    model: model,
                    prompt: prompt,
                    startOffset: startOffset,
                    endOffset: endOffset,
                    fps: fps,
                    mediaResolution: mediaResolution
                }
            }
        });

    } catch (error) {
        console.error('抖音视频分析失败:', error);

        // 处理不同类型的错误
        let errorMessage = '抖音视频分析失败';
        let statusCode = 500;

        if (error.response) {
            // API响应错误
            statusCode = error.response.status;
            errorMessage = error.response.data?.error?.message || error.response.data?.message || errorMessage;
            
            console.error('API错误响应:', {
                status: error.response.status,
                data: error.response.data
            });
        } else if (error.request) {
            // 网络错误
            errorMessage = '网络请求失败';
            console.error('网络错误:', error.message);
        } else {
            // 其他错误
            errorMessage = error.message;
            console.error('其他错误:', error.message);
        }

        res.status(statusCode).json({
            success: false,
            message: errorMessage,
            error: error.message,
            details: error.response?.data,
            troubleshooting: {
                suggestions: [
                    '检查抖音视频链接是否有效',
                    '确认视频是否为公开可访问',
                    '尝试使用不同的parseParams参数',
                    '检查网络连接是否正常'
                ],
                commonIssues: {
                    'parseError': '第三方解析服务可能暂时不可用',
                    'networkError': '网络连接问题或服务器响应超时',
                    'apiError': 'Gemini API调用失败，检查API密钥和模型名称'
                }
            }
        });
    }
});

/**
 * 批量抖音视频解析接口（仅解析，不分析）
 * POST /parse-douyin-batch
 * 
 * 请求参数:
 * - urls: 抖音视频URL数组 (必需)
 * - parseParams: 解析参数 (可选)
 */
app.post('/parse-douyin-batch', async (req, res) => {
    try {
        const { urls, parseParams, token } = req.body;  // 新增token参数

        if (!urls || !Array.isArray(urls) || urls.length === 0) {
            return res.status(400).json({
                success: false,
                message: '请提供有效的抖音视频URL数组',
                error: 'Valid URLs array is required'
            });
        }

        if (urls.length > 10) {
            return res.status(400).json({
                success: false,
                message: '批量解析最多支持10个视频',
                error: 'Maximum 10 URLs allowed'
            });
        }

        // 使用用户提供的token，如果没有则使用默认值
        const authToken = token || "f0515f1d146df58208898174589f9324";

        console.log(`开始批量解析${urls.length}个抖音视频...`, {
            token: authToken.substring(0, 8) + '...' // 只显示前8位用于日志
        });

        const results = [];
        
        // 第一种认证方式：带token和cookie
        const parseHeadersWithAuth = {
            'accept': 'application/json, text/javascript, */*; q=0.01',
            'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'authorization': authToken,  // 使用用户提供的token
            'content-type': 'application/json',
            'cookie': 'Hm_lvt_057901c4864e18220f403e79d3fc537c=1749479896; HMACCOUNT=812EE292BC076DAB; _s_prefix=082842284eae0b09441b8b67d0c96114; Hm_lpvt_057901c4864e18220f403e79d3fc537c=1749492853; buvid2=ea0202c0b30a49fca1a43cc8f2fc6125',
            'origin': 'https://www.xiazaitool.com',
            'referer': 'https://www.xiazaitool.com/dy',
            'priority': 'u=1, i',
            'sec-ch-ua': '"Google Chrome";v="135", "Not-A.Brand";v="8", "Chromium";v="135"',
            'sec-ch-ua-mobile': '?0',
            'sec-ch-ua-platform': '"macOS"',
            'sec-fetch-dest': 'empty',
            'sec-fetch-mode': 'cors',
            'sec-fetch-site': 'same-origin',
            'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
            'x-requested-with': 'XMLHttpRequest',
            'timestamg': Date.now().toString()
        };

        // 第二种认证方式：不带token和cookie
        const parseHeadersNoAuth = {
            'accept': 'application/json, text/javascript, */*; q=0.01',
            'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'authorization': 'null',
            'content-type': 'application/json',
            'origin': 'https://www.xiazaitool.com',
            'referer': 'https://www.xiazaitool.com/dy',
            'priority': 'u=1, i',
            'sec-ch-ua': '"Google Chrome";v="135", "Not-A.Brand";v="8", "Chromium";v="135"',
            'sec-ch-ua-mobile': '?0',
            'sec-ch-ua-platform': '"macOS"',
            'sec-fetch-dest': 'empty',
            'sec-fetch-mode': 'cors',
            'sec-fetch-site': 'same-origin',
            'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
            'x-requested-with': 'XMLHttpRequest'
        };

        for (let i = 0; i < urls.length; i++) {
            const url = urls[i];
            console.log(`解析第${i + 1}个视频: ${url}`);

            try {
                let parseResult = null;
                let videoUrl = null;
                let authMethod = 'unknown';

                // 首先尝试带token的请求
                try {
                    const parseRequestBodyWithToken = {
                        token: authToken,  // 使用用户提供的token
                        url: url,
                        platform: "douyin",
                        params: parseParams || "c4ddda703dbe412f62ea1447b1a6259213a3ee0b3828b72a204c0b4a719d335e"
                    };

                    const parseResponse = await axios.post(
                        'https://www.xiazaitool.com/video/parseVideoUrl',
                        parseRequestBodyWithToken,
                        {
                            headers: parseHeadersWithAuth,
                            timeout: 30000
                        }
                    );

                    parseResult = parseResponse.data;
                    authMethod = 'with-token';

                    if (parseResult.success && parseResult.data && parseResult.data.voideDeatilVoList) {
                        const videoDetails = parseResult.data.voideDeatilVoList;
                        if (videoDetails.length > 0 && videoDetails[0].url) {
                            videoUrl = videoDetails[0].url;
                        }
                    }
                } catch (authError) {
                    // 如果带token的请求失败，尝试不带token的请求
                    const parseRequestBody = {
                        url: url,
                        platform: "douyin",
                        params: parseParams || "c4ddda703dbe412f62ea1447b1a6259213a3ee0b3828b72a204c0b4a719d335e"
                    };

                    const parseResponse = await axios.post(
                        'https://www.xiazaitool.com/video/parseVideoUrl',
                        parseRequestBody,
                        {
                            headers: parseHeadersNoAuth,
                            timeout: 30000
                        }
                    );

                    parseResult = parseResponse.data;
                    authMethod = 'no-auth';

                    if (parseResult.success && parseResult.data && parseResult.data.voideDeatilVoList) {
                        const videoDetails = parseResult.data.voideDeatilVoList;
                        if (videoDetails.length > 0 && videoDetails[0].url) {
                            videoUrl = videoDetails[0].url;
                        }
                    }
                }

                results.push({
                    index: i + 1,
                    originalUrl: url,
                    success: !!videoUrl,
                    videoUrl: videoUrl,
                    parseResult: parseResult,
                    authMethod: authMethod,
                    error: videoUrl ? null : (parseResult?.message || '解析失败')
                });

                // 添加延迟避免请求过于频繁
                if (i < urls.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }

            } catch (error) {
                console.error(`解析第${i + 1}个视频失败:`, error.message);
                results.push({
                    index: i + 1,
                    originalUrl: url,
                    success: false,
                    videoUrl: null,
                    parseResult: null,
                    authMethod: 'failed',
                    error: error.message
                });
            }
        }

        const successCount = results.filter(r => r.success).length;
        console.log(`批量解析完成: ${successCount}/${urls.length} 成功`);

        res.json({
            success: true,
            message: `批量解析完成: ${successCount}/${urls.length} 成功`,
            data: {
                results: results,
                summary: {
                    total: urls.length,
                    success: successCount,
                    failed: urls.length - successCount,
                    successRate: `${((successCount / urls.length) * 100).toFixed(1)}%`
                }
            }
        });

    } catch (error) {
        console.error('批量解析失败:', error);
        res.status(500).json({
            success: false,
            message: '批量解析失败',
            error: error.message
        });
    }
});

/**
 * 多平台视频解析和分析接口（支持抖音、小红书等）
 * POST /analyze-social-video
 * 
 * 请求参数:
 * - url: 视频分享链接 (必需)
 * - platform: 平台类型 (可选，默认: "douyin"，支持: "douyin", "xiaohongshu")
 * - model: 模型名称 (可选，默认: "gemini-1.5-flash")
 * - apiKey: Google API密钥 (可选，默认从环境变量获取)
 * - prompt: 分析提示词 (可选，默认: "请分析这个视频的内容")
 * - startOffset: 开始时间偏移 (可选，格式: "1250s")
 * - endOffset: 结束时间偏移 (可选，格式: "1570s")
 * - fps: 自定义帧速率 (可选，默认: 2)
 * - mediaResolution: 媒体分辨率 (可选，默认: "low")
 * - parseParams: 解析参数 (可选，默认使用内置参数)
 * - token: 第三方解析服务认证token (可选，默认使用内置token)
 */
app.post('/analyze-social-video', async (req, res) => {
    try {
        const { 
            url, 
            platform,
            model, 
            apiKey, 
            prompt, 
            startOffset, 
            endOffset, 
            fps,
            mediaResolution,
            parseParams,
            token
        } = req.body;

        // 验证必需参数
        if (!url) {
            return res.status(400).json({
                success: false,
                message: '请提供视频URL',
                error: 'Video URL is required',
                example: {
                    url: "https://v.douyin.com/xxx/",
                    platform: "douyin"  // 可选，默认为douyin
                }
            });
        }

        // 设置默认值
        const videoPlatform = platform || 'douyin';  // 默认为抖音平台
        const videoModel = model || 'gemini-1.5-flash';  // 默认模型
        const videoApiKey = apiKey || process.env.GOOGLE_API_KEY || 'AIzaSyBJJJJJJJJJJJJJJJJJJJJJJJJJJJJJJJJJ';  // 默认API密钥
        const videoPrompt = prompt || '请分析这个视频的内容';  // 默认提示词
        const videoFps = fps || 2;  // 默认帧率
        const videoMediaResolution = mediaResolution || 'low';  // 默认分辨率
        const videoParseParams = parseParams || "746c0fb95be2257e2d388f91d0506bd999a6e60bffcf6cdab8bb7874600d5449";  // 默认解析参数
        const authToken = token || "a36a273cadcbce53b0ecbaf39c96b1c1";  // 默认认证token

        // 验证平台类型
        const supportedPlatforms = ['douyin', 'xiaohongshu'];
        if (!supportedPlatforms.includes(videoPlatform)) {
            return res.status(400).json({
                success: false,
                message: `不支持的平台类型: ${videoPlatform}`,
                error: 'Unsupported platform',
                supportedPlatforms: supportedPlatforms
            });
        }

        console.log('开始多平台视频解析和分析:', {
            url: url,
            platform: videoPlatform,
            model: videoModel,
            prompt: videoPrompt.substring(0, 100) + (videoPrompt.length > 100 ? '...' : ''),
            startOffset: startOffset,
            endOffset: endOffset,
            fps: videoFps,
            mediaResolution: videoMediaResolution,
            token: authToken.substring(0, 8) + '...' // 只显示前8位用于日志
        });

        // 第一步：解析视频获取真实视频URL
        console.log(`正在解析${videoPlatform}视频URL...`);
        
        // 构建解析请求 - 尝试多种认证方式
        const parseRequestBody = {
            url: url,
            platform: videoPlatform,
            params: videoParseParams
        };

        // 第一种认证方式：带token和完整cookie
        const parseHeadersWithAuth = {
            'accept': 'application/json, text/javascript, */*; q=0.01',
            'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'authorization': authToken,
            'content-type': 'application/json',
            'cookie': 'Hm_lvt_057901c4864e18220f403e79d3fc537c=1749479896; HMACCOUNT=812EE292BC076DAB; _s_prefix=082842284eae0b09441b8b67d0c96114; Hm_lpvt_057901c4864e18220f403e79d3fc537c=1749492853; buvid2=ea0202c0b30a49fca1a43cc8f2fc6125',
            'origin': 'https://www.xiazaitool.com',
            'priority': 'u=1, i',
            'referer': 'https://www.xiazaitool.com/dy',
            'sec-ch-ua': '"Google Chrome";v="135", "Not-A.Brand";v="8", "Chromium";v="135"',
            'sec-ch-ua-mobile': '?0',
            'sec-ch-ua-platform': '"macOS"',
            'sec-fetch-dest': 'empty',
            'sec-fetch-mode': 'cors',
            'sec-fetch-site': 'same-origin',
            'timestamg': Date.now().toString(),
            'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
            'x-requested-with': 'XMLHttpRequest'
        };

        // 第二种认证方式：不带token和cookie
        const parseHeadersNoAuth = {
            'accept': 'application/json, text/javascript, */*; q=0.01',
            'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'authorization': 'null',
            'content-type': 'application/json',
            'origin': 'https://www.xiazaitool.com',
            'referer': 'https://www.xiazaitool.com/dy',
            'priority': 'u=1, i',
            'sec-ch-ua': '"Google Chrome";v="135", "Not-A.Brand";v="8", "Chromium";v="135"',
            'sec-ch-ua-mobile': '?0',
            'sec-ch-ua-platform': '"macOS"',
            'sec-fetch-dest': 'empty',
            'sec-fetch-mode': 'cors',
            'sec-fetch-site': 'same-origin',
            'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
            'x-requested-with': 'XMLHttpRequest'
        };

        let videoUrl = null;
        let parseResult = null;
        let authMethod = 'unknown';

        try {
            // 首先尝试带token的请求
            console.log('尝试使用认证token进行解析...');
            const parseRequestBodyWithToken = {
                token: authToken,
                ...parseRequestBody
            };

            try {
                const parseResponse = await axios.post(
                    'https://www.xiazaitool.com/video/parseVideoUrl',
                    parseRequestBodyWithToken,
                    {
                        headers: parseHeadersWithAuth,
                        timeout: 30000
                    }
                );

                parseResult = parseResponse.data;
                authMethod = 'with-token';
                console.log('使用token认证成功');

                if (parseResult.success && parseResult.data && parseResult.data.voideDeatilVoList) {
                    const videoDetails = parseResult.data.voideDeatilVoList;
                    if (videoDetails.length > 0 && videoDetails[0].url) {
                        videoUrl = videoDetails[0].url;
                        console.log('成功获取视频URL:', videoUrl);
                    }
                }
            } catch (authError) {
                console.log('token认证失败，尝试无认证方式...');
                
                // 如果带token的请求失败，尝试不带token的请求
                const parseResponse = await axios.post(
                    'https://www.xiazaitool.com/video/parseVideoUrl',
                    parseRequestBody,
                    {
                        headers: parseHeadersNoAuth,
                        timeout: 30000
                    }
                );

                parseResult = parseResponse.data;
                authMethod = 'no-auth';
                console.log('无认证方式成功');

                if (parseResult.success && parseResult.data && parseResult.data.voideDeatilVoList) {
                    const videoDetails = parseResult.data.voideDeatilVoList;
                    if (videoDetails.length > 0 && videoDetails[0].url) {
                        videoUrl = videoDetails[0].url;
                        console.log('成功获取视频URL:', videoUrl);
                    }
                }
            }

            if (!videoUrl) {
                throw new Error(parseResult?.message || '解析结果中未找到视频URL');
            }

        } catch (parseError) {
            console.error(`${videoPlatform}视频解析失败:`, parseError);
            
            // 如果所有解析方式都失败，尝试直接使用原URL
            console.log('所有解析方式都失败，尝试直接使用原URL进行分析...');
            videoUrl = url;
            authMethod = 'fallback';
        }

        // 第二步：使用解析得到的视频URL进行分析
        console.log('开始视频内容分析...');

        // 检查是否为抖音CDN URL，如果是则需要先下载再上传
        const isDouyinCDN = videoUrl.includes('douyinvod.com') || videoUrl.includes('douyin');
        let finalVideoUri = videoUrl;

        if (isDouyinCDN) {
            console.log('检测到抖音CDN URL，开始下载视频并上传到Google文件服务...');
            
            try {
                // 下载视频文件
                console.log('正在下载视频文件...');
                const videoResponse = await axios.get(videoUrl, {
                    responseType: 'arraybuffer',
                    timeout: 60000, // 1分钟下载超时
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
                        'Referer': 'https://www.douyin.com/'
                    }
                });

                const videoBuffer = Buffer.from(videoResponse.data);
                console.log(`视频下载完成，大小: ${videoBuffer.length} bytes`);

                // 上传到Google文件服务
                console.log('正在上传视频到Google文件服务...');
                
                // 第一步：创建可恢复上传会话
                const numBytes = videoBuffer.length;
                const mimeType = 'video/mp4';
                const fileName = `douyin_video_${Date.now()}.mp4`;

                const initialResponse = await axios.post(
                    `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${videoApiKey}`,
                    {
                        file: {
                            display_name: fileName
                        }
                    },
                    {
                        headers: {
                            'X-Goog-Upload-Protocol': 'resumable',
                            'X-Goog-Upload-Command': 'start',
                            'X-Goog-Upload-Header-Content-Length': numBytes.toString(),
                            'X-Goog-Upload-Header-Content-Type': mimeType,
                            'Content-Type': 'application/json'
                        }
                    }
                );

                // 从响应头中获取上传URL
                const uploadUrl = initialResponse.headers['x-goog-upload-url'];
                
                if (!uploadUrl) {
                    throw new Error('未能获取上传URL');
                }

                console.log('获取到上传URL，开始上传视频内容...');

                // 第二步：上传视频内容
                const uploadResponse = await axios.put(uploadUrl, videoBuffer, {
                    headers: {
                        'Content-Length': numBytes.toString(),
                        'X-Goog-Upload-Offset': '0',
                        'X-Goog-Upload-Command': 'upload, finalize'
                    }
                });

                finalVideoUri = uploadResponse.data.file.uri;
                console.log('视频上传成功，获得URI:', finalVideoUri);

                // 等待文件处理完成
                const fileId = uploadResponse.data.file.name;
                console.log('等待文件处理完成，文件ID:', fileId);
                
                // 检查文件状态，最多等待60秒
                let fileReady = false;
                let attempts = 0;
                const maxAttempts = 12; // 12次 * 5秒 = 60秒
                
                while (!fileReady && attempts < maxAttempts) {
                    try {
                        const fileStatusResponse = await axios.get(
                            `https://generativelanguage.googleapis.com/v1beta/${fileId}?key=${videoApiKey}`
                        );
                        
                        const fileState = fileStatusResponse.data.state;
                        console.log(`文件状态检查 (${attempts + 1}/${maxAttempts}):`, fileState);
                        
                        if (fileState === 'ACTIVE') {
                            fileReady = true;
                            console.log('文件已准备就绪，可以进行分析');
                        } else if (fileState === 'FAILED') {
                            throw new Error('文件处理失败');
                        } else {
                            // 文件还在处理中，等待5秒后重试
                            console.log('文件还在处理中，等待5秒后重试...');
                            await new Promise(resolve => setTimeout(resolve, 5000));
                        }
                    } catch (statusError) {
                        console.error('检查文件状态失败:', statusError.message);
                        await new Promise(resolve => setTimeout(resolve, 5000));
                    }
                    
                    attempts++;
                }
                
                if (!fileReady) {
                    console.warn('文件处理超时，但仍尝试进行分析...');
                }

            } catch (uploadError) {
                console.error('视频下载或上传失败:', uploadError);
                console.log('回退到直接使用原始URL...');
                finalVideoUri = videoUrl; // 回退到原始URL
            }
        }

        // 构建视频分析请求内容
        const parts = [];

        // 添加视频数据部分
        const fileDataPart = {
            fileData: {
                fileUri: finalVideoUri
            }
        };

        // 如果有时间偏移或帧速率设置，添加视频元数据
        if (startOffset || endOffset || videoFps) {
            fileDataPart.videoMetadata = {};
            
            if (startOffset) {
                fileDataPart.videoMetadata.startOffset = startOffset;
            }
            
            if (endOffset) {
                fileDataPart.videoMetadata.endOffset = endOffset;
            }
            
            if (videoFps) {
                fileDataPart.videoMetadata.fps = parseInt(videoFps);
            }
        }

        parts.push(fileDataPart);

        // 添加文本提示
        parts.push({
            text: videoPrompt
        });

        // 构建请求体
        const requestBody = {
            contents: [{
                parts: parts
            }]
        };

        // 注意：gemini-1.5-flash模型不支持mediaResolution参数，所以不添加generationConfig
        // if (videoMediaResolution === 'low') {
        //     requestBody.generationConfig = {
        //         mediaResolution: 'MEDIA_RESOLUTION_LOW'
        //     };
        // }

        console.log('发送视频分析请求到Gemini API...');

        // 发送请求到Gemini API
        const response = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/${videoModel}:generateContent?key=${videoApiKey}`,
            requestBody,
            {
                headers: {
                    'Content-Type': 'application/json'
                },
                timeout: 120000 // 2分钟超时
            }
        );

        console.log(`${videoPlatform}视频分析完成`);

        // 返回成功响应
        res.json({
            success: true,
            message: `${videoPlatform}视频分析完成`,
            data: {
                analysis: response.data,
                parseInfo: {
                    originalUrl: url,
                    platform: videoPlatform,
                    parsedVideoUrl: videoUrl,
                    finalVideoUri: finalVideoUri,
                    wasUploaded: isDouyinCDN,
                    parseResult: parseResult,
                    parseSuccess: parseResult ? parseResult.success : false,
                    authMethod: authMethod
                },
                requestInfo: {
                    model: videoModel,
                    prompt: videoPrompt,
                    startOffset: startOffset,
                    endOffset: endOffset,
                    fps: videoFps,
                    mediaResolution: videoMediaResolution
                }
            }
        });

    } catch (error) {
        console.error('多平台视频分析失败:', error);

        // 处理不同类型的错误
        let errorMessage = '多平台视频分析失败';
        let statusCode = 500;

        if (error.response) {
            // API响应错误
            statusCode = error.response.status;
            errorMessage = error.response.data?.error?.message || error.response.data?.message || errorMessage;
            
            console.error('API错误响应:', {
                status: error.response.status,
                data: error.response.data
            });
        } else if (error.request) {
            // 网络错误
            errorMessage = '网络请求失败';
            console.error('网络错误:', error.message);
        } else {
            // 其他错误
            errorMessage = error.message;
            console.error('其他错误:', error.message);
        }

        res.status(statusCode).json({
            success: false,
            message: errorMessage,
            error: error.message,
            details: error.response?.data,
            troubleshooting: {
                suggestions: [
                    '检查视频链接是否有效',
                    '确认视频是否为公开可访问',
                    '尝试使用不同的parseParams参数',
                    '检查网络连接是否正常',
                    '确认platform参数是否正确'
                ],
                supportedPlatforms: ['douyin', 'xiaohongshu'],
                commonIssues: {
                    'parseError': '第三方解析服务可能暂时不可用',
                    'networkError': '网络连接问题或服务器响应超时',
                    'apiError': 'Gemini API调用失败，检查API密钥和模型名称',
                    'platformError': '不支持的平台类型，请检查platform参数'
                }
            }
        });
    }
});

/**
 * 批量多平台视频解析接口（仅解析，不分析）
 * POST /parse-social-videos-batch
 * 
 * 请求参数:
 * - videos: 视频信息数组 (必需，最多10个)
 *   - url: 视频URL (必需)
 *   - platform: 平台类型 (可选，默认: "douyin"，支持: "douyin", "xiaohongshu")
 * - token: 第三方解析服务认证token (可选，默认使用内置token)
 * - parseParams: 第三方解析服务参数 (可选，默认使用内置参数)
 */
app.post('/parse-social-videos-batch', async (req, res) => {
    try {
        const { videos, parseParams, token } = req.body;

        if (!videos || !Array.isArray(videos) || videos.length === 0) {
            return res.status(400).json({
                success: false,
                message: '请提供有效的视频信息数组',
                error: 'Valid videos array is required',
                example: {
                    videos: [
                        { url: "https://v.douyin.com/xxx/", platform: "douyin" },  // platform可选，默认为douyin
                        { url: "https://www.xiaohongshu.com/xxx", platform: "xiaohongshu" }
                    ]
                }
            });
        }

        if (videos.length > 10) {
            return res.status(400).json({
                success: false,
                message: '批量解析最多支持10个视频',
                error: 'Maximum 10 videos allowed'
            });
        }

        // 验证每个视频的参数并设置默认值
        for (let i = 0; i < videos.length; i++) {
            const video = videos[i];
            if (!video.url) {
                return res.status(400).json({
                    success: false,
                    message: `第${i + 1}个视频缺少URL`,
                    error: `Video ${i + 1} missing URL`
                });
            }
            // 为platform设置默认值
            if (!video.platform) {
                video.platform = 'douyin';  // 默认为抖音平台
            }
            // 验证平台类型
            const supportedPlatforms = ['douyin', 'xiaohongshu'];
            if (!supportedPlatforms.includes(video.platform)) {
                return res.status(400).json({
                    success: false,
                    message: `第${i + 1}个视频的平台类型不支持: ${video.platform}`,
                    error: `Video ${i + 1} unsupported platform`,
                    supportedPlatforms: supportedPlatforms
                });
            }
        }

        // 设置默认值
        const authToken = token || "a36a273cadcbce53b0ecbaf39c96b1c1";  // 默认认证token
        const videoParseParams = parseParams || "746c0fb95be2257e2d388f91d0506bd999a6e60bffcf6cdab8bb7874600d5449";  // 默认解析参数

        console.log(`开始批量解析${videos.length}个多平台视频...`, {
            token: authToken.substring(0, 8) + '...' // 只显示前8位用于日志
        });

        const results = [];
        
        // 第一种认证方式：带token和cookie
        const parseHeadersWithAuth = {
            'accept': 'application/json, text/javascript, */*; q=0.01',
            'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'authorization': authToken,  // 使用用户提供的token
            'content-type': 'application/json',
            'cookie': 'Hm_lvt_057901c4864e18220f403e79d3fc537c=1749479896; HMACCOUNT=812EE292BC076DAB; _s_prefix=082842284eae0b09441b8b67d0c96114; Hm_lpvt_057901c4864e18220f403e79d3fc537c=1749492853; buvid2=ea0202c0b30a49fca1a43cc8f2fc6125',
            'origin': 'https://www.xiazaitool.com',
            'referer': 'https://www.xiazaitool.com/dy',
            'priority': 'u=1, i',
            'sec-ch-ua': '"Google Chrome";v="135", "Not-A.Brand";v="8", "Chromium";v="135"',
            'sec-ch-ua-mobile': '?0',
            'sec-ch-ua-platform': '"macOS"',
            'sec-fetch-dest': 'empty',
            'sec-fetch-mode': 'cors',
            'sec-fetch-site': 'same-origin',
            'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
            'x-requested-with': 'XMLHttpRequest',
            'timestamg': Date.now().toString()
        };

        // 第二种认证方式：不带token和cookie
        const parseHeadersNoAuth = {
            'accept': 'application/json, text/javascript, */*; q=0.01',
            'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'authorization': 'null',
            'content-type': 'application/json',
            'origin': 'https://www.xiazaitool.com',
            'referer': 'https://www.xiazaitool.com/dy',
            'priority': 'u=1, i',
            'sec-ch-ua': '"Google Chrome";v="135", "Not-A.Brand";v="8", "Chromium";v="135"',
            'sec-ch-ua-mobile': '?0',
            'sec-ch-ua-platform': '"macOS"',
            'sec-fetch-dest': 'empty',
            'sec-fetch-mode': 'cors',
            'sec-fetch-site': 'same-origin',
            'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
            'x-requested-with': 'XMLHttpRequest'
        };

        for (let i = 0; i < videos.length; i++) {
            const video = videos[i];
            console.log(`解析第${i + 1}个视频: ${video.url} (${video.platform})`);

            try {
                let parseResult = null;
                let videoUrl = null;
                let authMethod = 'unknown';

                // 首先尝试带token的请求
                try {
                    const parseRequestBodyWithToken = {
                        token: authToken,  // 使用用户提供的token
                        url: video.url,
                        platform: video.platform,
                        params: videoParseParams
                    };

                    const parseResponse = await axios.post(
                        'https://www.xiazaitool.com/video/parseVideoUrl',
                        parseRequestBodyWithToken,
                        {
                            headers: parseHeadersWithAuth,
                            timeout: 30000
                        }
                    );

                    parseResult = parseResponse.data;
                    authMethod = 'with-token';

                    if (parseResult.success && parseResult.data && parseResult.data.voideDeatilVoList) {
                        const videoDetails = parseResult.data.voideDeatilVoList;
                        if (videoDetails.length > 0 && videoDetails[0].url) {
                            videoUrl = videoDetails[0].url;
                        }
                    }
                } catch (authError) {
                    // 如果带token的请求失败，尝试不带token的请求
                    const parseRequestBody = {
                        url: video.url,
                        platform: video.platform,
                        params: videoParseParams
                    };

                    const parseResponse = await axios.post(
                        'https://www.xiazaitool.com/video/parseVideoUrl',
                        parseRequestBody,
                        {
                            headers: parseHeadersNoAuth,
                            timeout: 30000
                        }
                    );

                    parseResult = parseResponse.data;
                    authMethod = 'no-auth';

                    if (parseResult.success && parseResult.data && parseResult.data.voideDeatilVoList) {
                        const videoDetails = parseResult.data.voideDeatilVoList;
                        if (videoDetails.length > 0 && videoDetails[0].url) {
                            videoUrl = videoDetails[0].url;
                        }
                    }
                }

                results.push({
                    index: i + 1,
                    originalUrl: video.url,
                    platform: video.platform,
                    success: !!videoUrl,
                    videoUrl: videoUrl,
                    parseResult: parseResult,
                    authMethod: authMethod,
                    error: videoUrl ? null : (parseResult?.message || '解析失败')
                });

                // 添加延迟避免请求过于频繁
                if (i < videos.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }

            } catch (error) {
                console.error(`解析第${i + 1}个视频失败:`, error.message);
                results.push({
                    index: i + 1,
                    originalUrl: video.url,
                    platform: video.platform,
                    success: false,
                    videoUrl: null,
                    parseResult: null,
                    authMethod: 'failed',
                    error: error.message
                });
            }
        }

        const successCount = results.filter(r => r.success).length;
        console.log(`批量解析完成: ${successCount}/${videos.length} 成功`);

        res.json({
            success: true,
            message: `批量解析完成: ${successCount}/${videos.length} 成功`,
            data: {
                results: results,
                summary: {
                    total: videos.length,
                    success: successCount,
                    failed: videos.length - successCount,
                    successRate: `${((successCount / videos.length) * 100).toFixed(1)}%`,
                    platforms: [...new Set(videos.map(v => v.platform))]
                }
            }
        });

    } catch (error) {
        console.error('批量解析失败:', error);
        res.status(500).json({
            success: false,
            message: '批量解析失败',
            error: error.message
        });
    }
});

// 错误处理中间件
app.use((error, req, res, next) => {
    console.error('服务器错误:', error);
    
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                success: false,
                message: '文件大小超过限制（最大100MB）',
                error: error.message
            });
        }
    }
    
    res.status(500).json({
        success: false,
        message: '服务器内部错误',
        error: error.message
    });
});

// 启动服务器
app.listen(PORT, () => {
    console.log(`🚀 Google Gemini文件上传与视频理解服务已启动`);
    console.log(`📡 服务地址: http://localhost:${PORT}`);
    console.log(`📋 API文档:`);
    console.log(`   POST /upload-file          - 上传文件到Google Gemini API`);
    console.log(`   POST /analyze-video        - 分析已上传的视频文件内容`);
    console.log(`   POST /analyze-youtube      - 分析YouTube视频内容`);
    console.log(`   POST /analyze-uploaded-video - 使用已上传文件URI进行视频分析`);
    console.log(`   POST /upload-and-analyze   - 上传文件并自动进行视频分析（一体化）`);
    console.log(`   POST /analyze-social-video - 解析并分析多平台视频内容（推荐）`);
    console.log(`   POST /parse-social-videos-batch - 批量解析多平台视频URL（仅解析）`);
    console.log(`   POST /analyze-douyin       - 解析并分析抖音视频内容（已废弃）`);
    console.log(`   POST /parse-douyin-batch   - 批量解析抖音视频URL（已废弃）`);
    console.log(`   GET  /health               - 健康检查`);
    console.log(`   GET  /info                 - 服务信息`);
    console.log(`⏰ 启动时间: ${new Date().toLocaleString()}`);
    console.log(`🔧 支持的工作流程:`);
    console.log(`   1. 分步操作：upload-file → analyze-uploaded-video`);
    console.log(`   2. 一体化操作：upload-and-analyze（推荐）`);
    console.log(`   3. YouTube分析：analyze-youtube`);
    console.log(`   4. 多平台视频分析：analyze-social-video（推荐）`);
    console.log(`   5. 批量多平台视频解析：parse-social-videos-batch`);
    console.log(`🎯 新功能: 多平台视频解析和分析 v5.1.0`);
    console.log(`   - 支持抖音、小红书等多个平台`);
    console.log(`   - 自动解析分享链接获取真实视频URL`);
    console.log(`   - 支持视频内容智能分析`);
    console.log(`   - 批量解析功能（最多10个视频）`);
    console.log(`   - 智能降级处理（解析失败时自动尝试原URL）`);
    console.log(`   - 多重认证机制和平台特定优化`);
    console.log(`   - 🆕 全面默认值支持：只需提供URL即可使用`);
    console.log(`   - 🆕 智能参数推断：platform、model、apiKey等都有默认值`);
});

// 优雅关闭
process.on('SIGTERM', () => {
    console.log('收到SIGTERM信号，正在关闭服务器...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('收到SIGINT信号，正在关闭服务器...');
    process.exit(0);
});