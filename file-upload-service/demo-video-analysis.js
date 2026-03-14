const axios = require('axios');

// 演示配置
const DEMO_CONFIG = {
    serverUrl: 'http://165.154.134.82:3002',
    apiKey: 'AIzaSyAINmA2yUT6psOiBXwtaK3OaF_FefUmciw',
    model: 'gemini-2.0-flash'
};

/**
 * 演示YouTube视频分析功能
 */
async function demoYouTubeAnalysis() {
    console.log('🎬 演示YouTube视频分析功能');
    console.log('=' .repeat(50));
    
    const examples = [
        {
            title: '经典音乐视频分析',
            youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            prompt: '请分析这个音乐视频的风格、场景和表演者的动作。',
            startOffset: '5s',
            endOffset: '25s'
        },
        {
            title: '教育内容分析',
            youtubeUrl: 'https://www.youtube.com/watch?v=kJQP7kiw5Fk',
            prompt: '请总结这个视频的主要内容和讲解要点。',
            startOffset: '0s',
            endOffset: '30s'
        }
    ];
    
    for (const example of examples) {
        try {
            console.log(`\n🧪 ${example.title}`);
            console.log(`📺 视频: ${example.youtubeUrl}`);
            console.log(`❓ 提示: ${example.prompt}`);
            console.log(`⏱️ 时间段: ${example.startOffset} - ${example.endOffset}`);
            console.log('📤 发送分析请求...');
            
            const requestData = {
                youtubeUrl: example.youtubeUrl,
                model: DEMO_CONFIG.model,
                apiKey: DEMO_CONFIG.apiKey,
                prompt: example.prompt,
                startOffset: example.startOffset,
                endOffset: example.endOffset
            };
            
            const response = await axios.post(
                `${DEMO_CONFIG.serverUrl}/analyze-youtube`,
                requestData,
                {
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    timeout: 120000 // 2分钟超时
                }
            );
            
            if (response.data.success && response.data.data.analysis.candidates) {
                const analysisText = response.data.data.analysis.candidates[0]?.content?.parts[0]?.text;
                console.log('✅ 分析成功！');
                console.log('📋 分析结果:');
                console.log(analysisText);
                
                // 显示token使用情况
                const usage = response.data.data.analysis.usageMetadata;
                console.log('\n📊 Token使用情况:');
                console.log(`   总Token: ${usage.totalTokenCount}`);
                console.log(`   提示Token: ${usage.promptTokenCount}`);
                console.log(`   响应Token: ${usage.candidatesTokenCount}`);
                
                if (usage.promptTokensDetails) {
                    console.log('   提示Token详情:');
                    usage.promptTokensDetails.forEach(detail => {
                        console.log(`     ${detail.modality}: ${detail.tokenCount}`);
                    });
                }
            } else {
                console.log('❌ 分析失败:', response.data);
            }
            
        } catch (error) {
            console.error(`❌ ${example.title}失败:`, error.message);
            
            if (error.response) {
                console.error('📋 错误详情:', {
                    status: error.response.status,
                    message: error.response.data?.message
                });
            }
        }
        
        console.log('\n' + '─'.repeat(50));
    }
}

/**
 * 演示服务信息
 */
async function demoServiceInfo() {
    try {
        console.log('📋 获取服务信息...');
        
        const response = await axios.get(`${DEMO_CONFIG.serverUrl}/info`);
        
        console.log('✅ 服务信息:');
        console.log(`   服务名称: ${response.data.service.name}`);
        console.log(`   版本: ${response.data.service.version}`);
        console.log(`   端口: ${response.data.service.port}`);
        console.log('   支持的接口:');
        
        Object.entries(response.data.service.endpoints).forEach(([endpoint, description]) => {
            console.log(`     ${endpoint}: ${description}`);
        });
        
        console.log('   视频理解功能:');
        response.data.service.videoAnalysisFeatures?.forEach(feature => {
            console.log(`     • ${feature}`);
        });
        
        console.log('   支持的视频格式:');
        response.data.service.supportedVideoFormats?.forEach(format => {
            console.log(`     • ${format}`);
        });
        
        console.log('   支持的模型:');
        response.data.service.supportedModels?.forEach(model => {
            console.log(`     • ${model}`);
        });
        
    } catch (error) {
        console.error('❌ 获取服务信息失败:', error.message);
    }
}

/**
 * 运行演示
 */
async function runDemo() {
    console.log('🚀 Google Gemini视频理解服务演示');
    console.log('🌐 服务地址:', DEMO_CONFIG.serverUrl);
    console.log('=' .repeat(60));
    
    try {
        // 演示服务信息
        await demoServiceInfo();
        console.log('\n');
        
        // 演示YouTube视频分析
        await demoYouTubeAnalysis();
        
        console.log('\n🎉 演示完成！');
        console.log('💡 您可以使用以下接口进行视频理解:');
        console.log('   • POST /analyze-video: 分析已上传的视频文件');
        console.log('   • POST /analyze-youtube: 分析YouTube视频');
        console.log('   • POST /upload-file: 上传视频文件到Gemini');
        
    } catch (error) {
        console.log('❌ 演示失败:', error.message);
        process.exit(1);
    }
}

// 如果直接运行此文件，则执行演示
if (require.main === module) {
    runDemo();
}

module.exports = {
    demoYouTubeAnalysis,
    demoServiceInfo,
    runDemo
}; 