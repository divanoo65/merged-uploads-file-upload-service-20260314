const fs = require('fs');
const path = require('path');
const FormData = require('form-data');
const axios = require('axios');

// 测试配置
const TEST_CONFIG = {
    serverUrl: 'http://165.154.134.82:3002',
    // 请替换为您的实际API密钥
    apiKey: 'YOUR_GOOGLE_API_KEY_HERE',
    model: 'gemini-2.0-flash'
};

/**
 * 创建测试图片文件
 */
function createTestImage() {
    const testImagePath = path.join(__dirname, 'test-image.txt');
    const testContent = 'This is a test file for Google Gemini file upload API testing.';
    fs.writeFileSync(testImagePath, testContent);
    return testImagePath;
}

/**
 * 测试文件上传功能
 */
async function testFileUpload() {
    try {
        console.log('🧪 开始测试Google Gemini文件上传服务...');
        
        // 创建测试文件
        const testFilePath = createTestImage();
        console.log('📄 创建测试文件:', testFilePath);
        
        // 准备表单数据
        const form = new FormData();
        form.append('file', fs.createReadStream(testFilePath));
        form.append('model', TEST_CONFIG.model);
        form.append('apiKey', TEST_CONFIG.apiKey);
        form.append('displayName', 'test-file.txt');
        
        console.log('📤 开始上传文件...');
        console.log('🔗 服务地址:', `${TEST_CONFIG.serverUrl}/upload-file`);
        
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
        console.log('📋 响应数据:', JSON.stringify(response.data, null, 2));
        
        // 清理测试文件
        fs.unlinkSync(testFilePath);
        console.log('🧹 清理测试文件完成');
        
        return response.data;
        
    } catch (error) {
        console.error('❌ 测试失败:', error.message);
        
        if (error.response) {
            console.error('📋 错误响应:', {
                status: error.response.status,
                data: error.response.data
            });
        }
        
        // 清理测试文件
        const testFilePath = path.join(__dirname, 'test-image.txt');
        if (fs.existsSync(testFilePath)) {
            fs.unlinkSync(testFilePath);
        }
        
        throw error;
    }
}

/**
 * 测试健康检查
 */
async function testHealthCheck() {
    try {
        console.log('🏥 测试健康检查...');
        
        const response = await axios.get(`${TEST_CONFIG.serverUrl}/health`);
        
        console.log('✅ 健康检查通过！');
        console.log('📋 服务状态:', response.data);
        
        return response.data;
        
    } catch (error) {
        console.error('❌ 健康检查失败:', error.message);
        throw error;
    }
}

/**
 * 测试服务信息
 */
async function testServiceInfo() {
    try {
        console.log('ℹ️ 获取服务信息...');
        
        const response = await axios.get(`${TEST_CONFIG.serverUrl}/info`);
        
        console.log('✅ 服务信息获取成功！');
        console.log('📋 服务详情:', JSON.stringify(response.data, null, 2));
        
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
    console.log('🚀 开始运行Google Gemini文件上传服务测试套件...');
    console.log('=' .repeat(60));
    
    try {
        // 测试健康检查
        await testHealthCheck();
        console.log('');
        
        // 测试服务信息
        await testServiceInfo();
        console.log('');
        
        // 检查API密钥配置
        if (TEST_CONFIG.apiKey === 'YOUR_GOOGLE_API_KEY_HERE') {
            console.log('⚠️ 警告: 请在测试前配置您的Google API密钥');
            console.log('📝 请编辑test.js文件，将YOUR_GOOGLE_API_KEY_HERE替换为实际的API密钥');
            return;
        }
        
        // 测试文件上传
        await testFileUpload();
        
        console.log('');
        console.log('🎉 所有测试通过！');
        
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
    testFileUpload,
    testHealthCheck,
    testServiceInfo,
    runAllTests
}; 