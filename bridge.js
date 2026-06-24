import { Zalo, ThreadType } from "zca-js";
import axios from "axios";
import express from "express";

const app = express();
app.use(express.json());

const N8N_PORT = 5888;
const BRIDGE_PORT = 3000;

let api = null;

async function sendToN8n(data) {
    // 1. Thử gửi vào cổng Production (Khi đã bật nút Active)
    try {
        await axios.post(`http://127.0.0.1:${N8N_PORT}/webhook/zalo-webhook`, data);
        console.log('--- Trả lời tự động (Production) thành công! ---');
        return;
    } catch (err) {
        // 2. Nếu Production lỗi 404, thử gửi vào cổng Test (Khi nhấn Execute Workflow)
        if (err.response && err.response.status === 404) {
            try {
                await axios.post(`http://127.0.0.1:${N8N_PORT}/webhook-test/zalo-webhook`, data);
                console.log('--- Gửi tới n8n (Test) thành công ---');
                return;
            } catch (testErr) {
                console.error('LỖI: n8n đang TẮT. Hãy nhấn "Execute Workflow" hoặc gạt nút "Active" trong n8n!');
            }
        } else {
            console.error('LỖI KẾT NỐI n8n:', err.message);
        }
    }
}

async function startBridge() {
    try {
        console.log('--- Đang khởi tạo Zalo Bridge ---');
        const zalo = new Zalo();
        api = await zalo.loginQR();
        console.log('--- Đăng nhập thành công! ---');

        api.listener.on("message", async (message) => {
            const isPlainText = typeof message.data.content === "string";
            if (message.isSelf || !isPlainText) return;

            console.log(`Nhận tin nhắn: ${message.data.content}`);
            
            await sendToN8n({
                threadId: message.threadId,
                threadType: message.type,
                content: message.data.content,
                messageData: message.data
            });
        });

        api.listener.start();
        console.log('--- Đang lắng nghe tin nhắn Zalo... ---');
    } catch (error) {
        console.error('Lỗi khởi động Bridge:', error);
    }
}

app.post('/send-message', async (req, res) => {
    const { threadId, threadType, msg, quote } = req.body;
    if (api && threadId && msg) {
        try {
            await api.sendMessage({ msg, quote: quote || null }, threadId, threadType || ThreadType.User);
            console.log(`Đã gửi phản hồi cho ${threadId}`);
            res.status(200).send({ status: 'success' });
        } catch (err) {
            console.error('Lỗi khi gửi tin nhắn Zalo:', err);
            res.status(500).send({ error: err.message });
        }
    } else {
        res.status(400).send({ error: 'Thiếu dữ liệu' });
    }
});

app.listen(BRIDGE_PORT, () => {
    console.log(`Bridge Server đang chạy tại port ${BRIDGE_PORT}`);
    startBridge();
});
