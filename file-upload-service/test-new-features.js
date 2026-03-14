const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

// 配置
const API_BASE_URL = 'http://165.154.134.82:3002';
const API_KEY = 'AIzaSyAINmA2yUT6psOiBXwtaK3OaF_FefUmciw'; // 用户提供的有效API密钥
const MODEL = 'gemini-1.5-pro';

/**
 * 演示新功能：使用已上传文件URI进行视频分析
 */
async function demonstrateUploadThenAnalyze() {
    console.log('\n🔄 演示功能1: 分步操作 - 先上传文件，再分析');
    console.log('=' .repeat(60));

    try {
        // 第一步：上传文件
        console.log('步骤1: 上传测试视频文件...');
        
        // 这里使用一个小的测试视频文件，您需要替换为实际的视频文件路径
        const testVideoPath = path.join(__dirname, 'test-video.mp4');
        
        // 检查测试文件是否存在
        if (!fs.existsSync(testVideoPath)) {
            console.log('⚠️  测试视频文件不存在，跳过此演示');
            console.log('   请将测试视频文件命名为 test-video.mp4 并放在当前目录');
            return;
        }

        const uploadFormData = new FormData();
        uploadFormData.append('file', fs.createReadStream(testVideoPath));
        uploadFormData.append('model', MODEL);
        uploadFormData.append('apiKey', API_KEY);
        uploadFormData.append('displayName', 'Test Video for Analysis');

        const uploadResponse = await axios.post(`${API_BASE_URL}/upload-file`, uploadFormData, {
            headers: {
                ...uploadFormData.getHeaders()
            },
            timeout: 60000
        });

        if (!uploadResponse.data.success) {
            throw new Error('文件上传失败: ' + uploadResponse.data.message);
        }

        const fileUri = uploadResponse.data.data.file.file.uri;
        console.log('✅ 文件上传成功!');
        console.log('   文件URI:', fileUri);

        // 第二步：使用URI进行视频分析
        console.log('\n步骤2: 使用上传的文件URI进行视频分析...');
        
        const analysisResponse = await axios.post(`${API_BASE_URL}/analyze-uploaded-video`, {
            fileUri: fileUri,
            model: MODEL,
            apiKey: API_KEY,
            prompt: '请详细描述这个视频的内容，包括场景、人物、动作等。',
            fps: 1,
            mediaResolution: 'low'
        });

        if (!analysisResponse.data.success) {
            throw new Error('视频分析失败: ' + analysisResponse.data.message);
        }

        console.log('✅ 视频分析完成!');
        console.log('📊 分析结果:');
        console.log(JSON.stringify(analysisResponse.data.data.analysis, null, 2));

    } catch (error) {
        console.error('❌ 演示失败:', error.response?.data || error.message);
    }
}

/**
 * 演示新功能：一体化上传和分析
 */
async function demonstrateUploadAndAnalyze() {
    console.log('\n🚀 演示功能2: 一体化操作 - 上传文件并自动分析');
    console.log('=' .repeat(60));

    try {
        // 这里使用一个小的测试视频文件
        const testVideoPath = path.join(__dirname, 'test-video.mp4');
        
        // 检查测试文件是否存在
        if (!fs.existsSync(testVideoPath)) {
            console.log('⚠️  测试视频文件不存在，跳过此演示');
            console.log('   请将测试视频文件命名为 test-video.mp4 并放在当前目录');
            return;
        }

        console.log('开始一体化上传和分析流程...');
        
        const formData = new FormData();
        formData.append('file', fs.createReadStream(testVideoPath));
        formData.append('model', MODEL);
        formData.append('apiKey', API_KEY);
        formData.append('prompt', '请分析这个视频的主要内容，并总结3个关键要点。');
        formData.append('displayName', 'One-Click Analysis Test Video');
        formData.append('fps', '1');
        formData.append('mediaResolution', 'low');

        const response = await axios.post(`${API_BASE_URL}/upload-and-analyze`, formData, {
            headers: {
                ...formData.getHeaders()
            },
            timeout: 180000 // 3分钟超时，因为包含上传+等待+分析
        });

        if (!response.data.success) {
            throw new Error('一体化流程失败: ' + response.data.message);
        }

        console.log('✅ 一体化流程完成!');
        console.log('📁 上传信息:');
        console.log('   文件URI:', response.data.data.uploadInfo.fileUri);
        console.log('   文件大小:', response.data.data.uploadInfo.size, 'bytes');
        console.log('   文件类型:', response.data.data.uploadInfo.mimeType);
        
        console.log('\n📊 分析结果:');
        console.log(JSON.stringify(response.data.data.analysis, null, 2));

    } catch (error) {
        console.error('❌ 演示失败:', error.response?.data || error.message);
    }
}

/**
 * 演示现有功能：YouTube视频分析（作为对比）
 */
async function demonstrateYouTubeAnalysis() {
    console.log('\n📺 演示功能3: YouTube视频分析（对比功能）');
    console.log('=' .repeat(60));

    try {
        console.log('开始分析YouTube视频...');
        
        const response = await axios.post(`${API_BASE_URL}/analyze-youtube`, {
            youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', // 经典的测试视频
            model: MODEL,
            apiKey: API_KEY,
            prompt: '请简要描述这个视频的内容。',
            startOffset: '0s',
            endOffset: '30s'
        });

        if (!response.data.success) {
            throw new Error('YouTube视频分析失败: ' + response.data.message);
        }

        console.log('✅ YouTube视频分析完成!');
        console.log('📊 分析结果:');
        console.log(JSON.stringify(response.data.data.analysis, null, 2));

    } catch (error) {
        console.error('❌ YouTube分析失败:', error.response?.data || error.message);
    }
}

/**
 * 主函数
 */
async function main() {
    console.log('🎥 Google Gemini视频理解服务 - 新功能演示');
    console.log('服务地址:', API_BASE_URL);
    console.log('使用模型:', MODEL);
    console.log('\n注意：请确保您已经：');
    console.log('1. 设置了有效的Google API密钥');
    console.log('2. 在当前目录放置了名为 test-video.mp4 的测试视频文件');
    console.log('3. 确认远程服务正在运行');

    // 检查服务状态
    try {
        const healthResponse = await axios.get(`${API_BASE_URL}/health`);
        if (healthResponse.data.success) {
            console.log('✅ 服务状态正常\n');
        }
    } catch (error) {
        console.error('❌ 服务连接失败:', error.message);
        return;
    }

    // 演示三种功能
    await demonstrateUploadThenAnalyze();
    await new Promise(resolve => setTimeout(resolve, 2000)); // 等待2秒

    await demonstrateUploadAndAnalyze();
    await new Promise(resolve => setTimeout(resolve, 2000)); // 等待2秒

    await demonstrateYouTubeAnalysis();

    console.log('\n🎉 所有演示完成！');
    console.log('\n📝 功能总结：');
    console.log('✨ 新功能1: POST /analyze-uploaded-video - 使用已上传文件URI进行分析');
    console.log('✨ 新功能2: POST /upload-and-analyze - 一体化上传和分析流程');
    console.log('🔄 现有功能: POST /analyze-youtube - YouTube视频直接分析');
    console.log('\n💡 使用建议：');
    console.log('• 对于需要多次分析同一个文件的场景，使用分步操作（功能1）');
    console.log('• 对于一次性分析需求，推荐使用一体化操作（功能2）');
    console.log('• 对于YouTube视频，直接使用YouTube分析功能');
}

// 运行演示
if (require.main === module) {
    main().catch(console.error);
} 