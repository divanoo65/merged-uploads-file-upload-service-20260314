const axios = require('axios');

// 测试配置
const TEST_CONFIG = {
    serverUrl: 'http://165.154.134.82:3002',
    apiKey: process.env.GOOGLE_API_KEY || 'AIzaSyAINmA2yUT6psOiBXwtaK3OaF_FefUmciw',
    model: 'gemini-2.0-flash'
};

/**
 * 测试视频文件分析
 */
async function testVideoAnalysis() {
    try {
        console.log('🧪 测试视频文件分析...');
        
        // 使用之前上传的视频文件URI
        const fileUri = 'https://generativelanguage.googleapis.com/v1beta/files/23nru3zx15hv';
        
        const requestData = {
            fileUri: fileUri,
            model: TEST_CONFIG.model,
            apiKey: TEST_CONFIG.apiKey,
            prompt: '请详细描述这个视频的内容，包括视觉元素、动作和场景。',
            fps: 1,
            mediaResolution: 'default'
        };
        
        console.log('📤 发送视频分析请求...');
        console.log('📋 请求参数:', {
            fileUri: fileUri,
            model: requestData.model,
            prompt: requestData.prompt,
            fps: requestData.fps,
            mediaResolution: requestData.mediaResolution
        });
        
        const response = await axios.post(
            `${TEST_CONFIG.serverUrl}/analyze-video`,
            requestData,
            {
                headers: {
                    'Content-Type': 'application/json'
                },
                timeout: 120000 // 2分钟超时
            }
        );
        
        console.log('✅ 视频分析成功！');
        console.log('📋 分析结果:');
        
        if (response.data.success && response.data.data.analysis.candidates) {
            const analysisText = response.data.data.analysis.candidates[0]?.content?.parts[0]?.text;
            console.log('🎬 视频内容分析:');
            console.log(analysisText);
        } else {
            console.log(JSON.stringify(response.data, null, 2));
        }
        
        return response.data;
        
    } catch (error) {
        console.error('❌ 视频分析测试失败:', error.message);
        
        if (error.response) {
            console.error('📋 错误响应:', {
                status: error.response.status,
                statusText: error.response.statusText,
                data: error.response.data
            });
        }
        
        throw error;
    }
}

/**
 * 测试YouTube视频分析
 */
async function testYouTubeAnalysis() {
    try {
        console.log('🧪 测试YouTube视频分析...');
        
        const requestData = {
            youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            model: TEST_CONFIG.model,
            apiKey: TEST_CONFIG.apiKey,
            prompt: '请简要描述这个YouTube视频的内容和主题。',
            startOffset: '10s',
            endOffset: '30s'
        };
        
        console.log('📤 发送YouTube视频分析请求...');
        console.log('📋 请求参数:', {
            youtubeUrl: requestData.youtubeUrl,
            model: requestData.model,
            prompt: requestData.prompt,
            startOffset: requestData.startOffset,
            endOffset: requestData.endOffset
        });
        
        const response = await axios.post(
            `${TEST_CONFIG.serverUrl}/analyze-youtube`,
            requestData,
            {
                headers: {
                    'Content-Type': 'application/json'
                },
                timeout: 120000 // 2分钟超时
            }
        );
        
        console.log('✅ YouTube视频分析成功！');
        console.log('📋 分析结果:');
        
        if (response.data.success && response.data.data.analysis.candidates) {
            const analysisText = response.data.data.analysis.candidates[0]?.content?.parts[0]?.text;
            console.log('🎬 YouTube视频内容分析:');
            console.log(analysisText);
        } else {
            console.log(JSON.stringify(response.data, null, 2));
        }
        
        return response.data;
        
    } catch (error) {
        console.error('❌ YouTube视频分析测试失败:', error.message);
        
        if (error.response) {
            console.error('📋 错误响应:', {
                status: error.response.status,
                statusText: error.response.statusText,
                data: error.response.data
            });
        }
        
        throw error;
    }
}

/**
 * 测试服务信息
 */
async function testServiceInfo() {
    try {
        console.log('ℹ️ 获取更新后的服务信息...');
        
        const response = await axios.get(`${TEST_CONFIG.serverUrl}/info`);
        
        console.log('✅ 服务信息获取成功！');
        console.log('📋 服务详情:');
        console.log(JSON.stringify(response.data, null, 2));
        
        return response.data;
        
    } catch (error) {
        console.error('❌ 获取服务信息失败:', error.message);
        throw error;
    }
}

/**
 * 运行所有测试
 */
async function runAllTests() {
    console.log('🚀 开始运行视频理解服务测试套件...');
    console.log('=' .repeat(60));
    
    try {
        // 测试服务信息
        await testServiceInfo();
        console.log('');
        
        // 检查API密钥配置
        if (TEST_CONFIG.apiKey === 'YOUR_GOOGLE_API_KEY_HERE') {
            console.log('⚠️ 警告: 请设置环境变量GOOGLE_API_KEY或修改脚本中的API密钥');
            console.log('📝 使用方法: GOOGLE_API_KEY=your_key node test-video-analysis.js');
            return;
        }
        
        // 测试视频文件分析
        await testVideoAnalysis();
        console.log('');
        
        // 测试YouTube视频分析
        console.log('⚠️ 注意: YouTube视频分析可能需要更长时间...');
        await testYouTubeAnalysis();
        
        console.log('');
        console.log('🎉 所有视频理解测试通过！');
        
    } catch (error) {
        console.log('');
        console.log('❌ 测试失败:', error.message);
        process.exit(1);
    }
}

// 如果直接运行此文件，则执行测试
if (require.main === module) {
    runAllTests();
}

module.exports = {
    testVideoAnalysis,
    testYouTubeAnalysis,
    testServiceInfo,
    runAllTests
}; 