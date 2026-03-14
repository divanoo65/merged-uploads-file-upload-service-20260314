const fs = require('fs');
const path = require('path');
const FormData = require('form-data');
const axios = require('axios');

// 测试配置
const TEST_CONFIG = {
    serverUrl: 'http://165.154.134.82:3002',
    // 请替换为您的实际API密钥
    apiKey: process.env.GOOGLE_API_KEY || 'YOUR_GOOGLE_API_KEY_HERE',
    model: 'gemini-2.0-flash'
};

/**
 * 创建测试文件
 */
function createTestFile() {
    const testFilePath = path.join(__dirname, 'test-file.txt');
    const testContent = `这是一个测试文件，用于测试Google Gemini文件上传API。
创建时间: ${new Date().toISOString()}
测试内容: Hello, Gemini API!`;
    fs.writeFileSync(testFilePath, testContent);
    return testFilePath;
}

/**
 * 测试文件上传功能
 */
async function testFileUpload() {
    try {
        console.log('🧪 开始测试Google Gemini文件上传服务...');
        console.log('🔗 服务地址:', TEST_CONFIG.serverUrl);
        
        // 检查API密钥
        if (TEST_CONFIG.apiKey === 'YOUR_GOOGLE_API_KEY_HERE') {
            console.log('⚠️ 警告: 请设置环境变量GOOGLE_API_KEY或修改脚本中的API密钥');
            console.log('📝 使用方法: GOOGLE_API_KEY=your_key node test-upload.js');
            return;
        }
        
        // 创建测试文件
        const testFilePath = createTestFile();
        console.log('📄 创建测试文件:', testFilePath);
        
        // 准备表单数据
        const form = new FormData();
        form.append('file', fs.createReadStream(testFilePath));
        form.append('model', TEST_CONFIG.model);
        form.append('apiKey', TEST_CONFIG.apiKey);
        form.append('displayName', 'gemini-test-file.txt');
        
        console.log('📤 开始上传文件...');
        console.log('📋 上传参数:', {
            model: TEST_CONFIG.model,
            displayName: 'gemini-test-file.txt',
            fileSize: fs.statSync(testFilePath).size
        });
        
        // 发送请求
        const response = await axios.post(
            `${TEST_CONFIG.serverUrl}/upload-file`,
            form,
            {
                headers: {
                    ...form.getHeaders(),
                },
                timeout: 60000 // 60秒超时
            }
        );
        
        console.log('✅ 上传成功！');
        console.log('📋 响应数据:');
        console.log(JSON.stringify(response.data, null, 2));
        
        // 清理测试文件
        fs.unlinkSync(testFilePath);
        console.log('🧹 清理测试文件完成');
        
        return response.data;
        
    } catch (error) {
        console.error('❌ 测试失败:', error.message);
        
        if (error.response) {
            console.error('📋 错误响应:', {
                status: error.response.status,
                statusText: error.response.statusText,
                data: error.response.data
            });
        } else if (error.request) {
            console.error('📋 网络错误:', error.code || error.message);
        }
        
        // 清理测试文件
        const testFilePath = path.join(__dirname, 'test-file.txt');
        if (fs.existsSync(testFilePath)) {
            fs.unlinkSync(testFilePath);
        }
        
        throw error;
    }
}

// 如果直接运行此文件，则执行测试
if (require.main === module) {
    testFileUpload().catch(error => {
        console.error('测试失败:', error.message);
        process.exit(1);
    });
}

module.exports = { testFileUpload }; 