/**
 * 🚀 WB Analytics Server
 * Аналитический модуль для селлеров Wildberries
 * 
 * Автор: MarketGen Pro
 */

// Подключаем необходимые модули
const express = require('express');
const axios = require('axios');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

// Создаём приложение Express
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware (промежуточные обработчики)
app.use(cors());                              // Разрешаем запросы с других доменов
app.use(express.json());                      // Парсим JSON в теле запросов
app.use(express.static(path.join(__dirname, 'public'))); // Отдаём статику для Mini App

// ============================================
// 🔑 КОНФИГУРАЦИЯ API WILDBERRIES
// ============================================

const WB_API_TOKEN = process.env.WB_API_TOKEN || 'your_token_here';

// Проверка наличия токена при старте
if (WB_API_TOKEN === 'your_token_here') {
    console.warn('⚠️  ВНИМАНИЕ: WB_API_TOKEN не настроен! Используются демо-данные.');
    console.warn('   Добавьте токен в файл .env для работы с реальным API.');
}

// Базовые URL для разных API Wildberries
const WB_API = {
    statistics: 'https://statistics-api.wildberries.ru',
    content: 'https://content-api.wildberries.ru',
    marketplace: 'https://marketplace-api.wildberries.ru',
    advert: 'https://advert-api.wildberries.ru',
    analytics: 'https://seller-analytics-api.wildberries.ru'
};

// ============================================
// 🔧 УНИВЕРСАЛЬНАЯ ФУНКЦИЯ ЗАПРОСОВ К WB API
// ============================================

/**
 * Выполняет запрос к API Wildberries
 * @param {string} baseUrl - Базовый URL API (statistics, content, etc.)
 * @param {string} endpoint - Эндпоинт API
 * @param {string} method - HTTP метод (GET, POST, etc.)
 * @param {object} data - Тело запроса (для POST)
 * @param {object} params - Query параметры (для GET)
 * @returns {Promise<{success: boolean, data?: any, error?: string}>}
 */
async function wbRequest(baseUrl, endpoint, method = 'GET', data = null, params = null) {
    try {
        console.log(`📡 WB API запрос: ${method} ${baseUrl}${endpoint}`);
        
        const config = {
            method,
            url: `${baseUrl}${endpoint}`,
            headers: {
                // ⭐ ВАЖНО: Токен передаётся в заголовке Authorization
                'Authorization': WB_API_TOKEN,
                'Content-Type': 'application/json'
            },
            timeout: 30000 // 30 секунд таймаут
        };
        
        // Добавляем тело запроса для POST/PUT
        if (data) {
            config.data = data;
        }
        
        // Добавляем query-параметры для GET
        if (params) {
            config.params = params;
        }
        
        const response = await axios(config);
        
        console.log(`✅ WB API ответ: ${response.status} (${Array.isArray(response.data) ? response.data.length + ' записей' : 'объект'})`);
        
        return { success: true, data: response.data };
        
    } catch (error) {
        // Подробная обработка ошибок
        const status = error.response?.status;
        const message = error.response?.data?.message || error.message;
        
        console.error(`❌ WB API ошибка [${status}]: ${message}`);
        
        // Расшифровка частых ошибок
        let userMessage = message;
        if (status === 401) userMessage = 'Неверный API-токен. Проверьте настройки.';
        if (status === 403) userMessage = 'Нет доступа. Проверьте права токена.';
        if (status === 429) userMessage = 'Слишком много запросов. Подождите минуту.';
        if (status === 500) userMessage = 'Ошибка сервера WB. Попробуйте позже.';
        
        return { 
            success: false, 
            error: userMessage,
            status 
        };
    }
}

// ============================================
// 📦 МАРШРУТЫ: ОСТАТКИ И ПРОГНОЗ
// ============================================

/**
 * GET /api/stocks
 * Получение остатков товаров со всех складов
 */
app.get('/api/stocks', async (req, res) => {
    const result = await wbRequest(
        WB_API.marketplace,
        '/api/v3/stocks/' + (process.env.WB_WAREHOUSE_ID || '0')
    );
    
    if (result.success) {
        res.json(result.data);
    } else {
        res.status(500).json({ error: result.error });
    }
});

/**
 * GET /api/sales
 * Получение продаж за последние 7 дней
 */
app.get('/api/sales', async (req, res) => {
    // Дата 7 дней назад в формате RFC3339
    const dateFrom = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
        .toISOString();
    
    const result = await wbRequest(
        WB_API.statistics,
        `/api/v1/supplier/sales?dateFrom=${dateFrom}`
    );
    
    if (result.success) {
        res.json(result.data);
    } else {
        res.status(500).json({ error: result.error });
    }
});

/**
 * GET /api/forecast
 * 🧠 ГЛАВНАЯ ЛОГИКА: Прогноз остатков
 * Формула: Текущий остаток / Средние продажи за 7 дней = Дней осталось
 */
app.get('/api/forecast', async (req, res) => {
    try {
        // 1. Получаем остатки (заглушка для примера)
        // В реальном проекте - запрос к WB API
        const stocksData = await getStocksFromWB();
        
        // 2. Получаем продажи за 7 дней
        const salesData = await getSalesFromWB();
        
        // 3. Считаем прогноз для каждого товара
        const forecast = calculateForecast(stocksData, salesData);
        
        res.json({
            success: true,
            updatedAt: new Date().toISOString(),
            data: forecast
        });
        
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            error: error.message 
        });
    }
});

// ============================================
// 📦 РЕАЛЬНЫЕ ФУНКЦИИ ДЛЯ РАБОТЫ С WB API
// ============================================

/**
 * Получение остатков товаров со складов WB
 * Документация: https://openapi.wildberries.ru/marketplace/api/ru/#tag/Ostatki-na-skladah
 */
async function getStocksFromWB() {
    // Проверяем, настроен ли токен
    if (WB_API_TOKEN === 'your_token_here') {
        console.log('ℹ️  Токен не настроен, возвращаем демо-данные');
        return getDemoStocks();
    }
    
    try {
        // ============================================
        // 🔥 РЕАЛЬНЫЙ ЗАПРОС К API WILDBERRIES
        // ============================================
        
        // Метод 1: Остатки на складах WB (FBO)
        const result = await wbRequest(
            WB_API.statistics,
            '/api/v1/supplier/stocks',
            'GET',
            null,
            { dateFrom: getDateWeekAgo() } // Обязательный параметр
        );
        
        if (!result.success) {
            console.warn('⚠️  Ошибка API, используем демо-данные:', result.error);
            return getDemoStocks();
        }
        
        // Преобразуем данные WB в наш формат
        const stocks = result.data.map(item => ({
            nmId: item.nmId,                           // Артикул WB
            sku: item.supplierArticle || 'N/A',        // Артикул продавца
            name: item.subject || 'Без названия',      // Категория/название
            brand: item.brand || '',                   // Бренд
            barcode: item.barcode,                     // Штрих-код
            stock: item.quantity || 0,                 // Количество на складе
            warehouse: item.warehouseName || 'Склад WB', // Название склада
            price: item.Price || 0,                    // Цена
            inWayToClient: item.inWayToClient || 0,    // В пути к клиенту
            inWayFromClient: item.inWayFromClient || 0 // В пути от клиента (возврат)
        }));
        
        // Группируем по nmId (суммируем остатки с разных складов)
        const groupedStocks = groupStocksByNmId(stocks);
        
        console.log(`📦 Получено ${groupedStocks.length} уникальных товаров`);
        return groupedStocks;
        
    } catch (error) {
        console.error('❌ Критическая ошибка getStocksFromWB:', error);
        return getDemoStocks();
    }
}

/**
 * Получение продаж за последние 7 дней
 * Документация: https://openapi.wildberries.ru/statistics/api/ru/#tag/Statistika/paths/~1api~1v1~1supplier~1sales/get
 */
async function getSalesFromWB() {
    if (WB_API_TOKEN === 'your_token_here') {
        return getDemoSales();
    }
    
    try {
        // ============================================
        // 🔥 РЕАЛЬНЫЙ ЗАПРОС ПРОДАЖ
        // ============================================
        
        const result = await wbRequest(
            WB_API.statistics,
            '/api/v1/supplier/sales',
            'GET',
            null,
            { 
                dateFrom: getDateWeekAgo(),  // От какой даты
                flag: 0                       // 0 = все продажи
            }
        );
        
        if (!result.success) {
            console.warn('⚠️  Ошибка получения продаж:', result.error);
            return getDemoSales();
        }
        
        // Группируем продажи по nmId и считаем количество
        const salesByNmId = {};
        
        result.data.forEach(sale => {
            const nmId = sale.nmId;
            if (!salesByNmId[nmId]) {
                salesByNmId[nmId] = 0;
            }
            // Учитываем только успешные продажи (не отменённые)
            if (sale.isCancel === false || sale.isCancel === 0) {
                salesByNmId[nmId]++;
            }
        });
        
        console.log(`🛒 Получено продаж по ${Object.keys(salesByNmId).length} товарам`);
        return salesByNmId;
        
    } catch (error) {
        console.error('❌ Критическая ошибка getSalesFromWB:', error);
        return getDemoSales();
    }
}

/**
 * Получение статистики рекламных кампаний
 * Документация: https://openapi.wildberries.ru/promotion/api/ru/
 */
async function getAdvertisingFromWB() {
    if (WB_API_TOKEN === 'your_token_here') {
        return getDemoAdvertising();
    }
    
    try {
        // Получаем список кампаний
        const campaignsResult = await wbRequest(
            WB_API.advert,
            '/adv/v1/promotion/count',
            'GET'
        );
        
        if (!campaignsResult.success) {
            return getDemoAdvertising();
        }
        
        // Получаем баланс
        const balanceResult = await wbRequest(
            WB_API.advert,
            '/adv/v1/balance',
            'GET'
        );
        
        return {
            campaigns: campaignsResult.data?.adverts || [],
            balance: balanceResult.data?.balance || 0,
            currency: 'RUB'
        };
        
    } catch (error) {
        console.error('❌ Ошибка получения рекламы:', error);
        return getDemoAdvertising();
    }
}

// ============================================
// 🔧 ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ============================================

/**
 * Получить дату неделю назад в формате RFC3339
 */
function getDateWeekAgo() {
    const date = new Date();
    date.setDate(date.getDate() - 7);
    return date.toISOString().split('T')[0]; // Формат: 2024-01-15
}

/**
 * Группировка остатков по nmId (суммирование с разных складов)
 */
function groupStocksByNmId(stocks) {
    const grouped = {};
    
    stocks.forEach(item => {
        if (!grouped[item.nmId]) {
            grouped[item.nmId] = {
                ...item,
                warehouses: [item.warehouse]
            };
        } else {
            grouped[item.nmId].stock += item.stock;
            if (!grouped[item.nmId].warehouses.includes(item.warehouse)) {
                grouped[item.nmId].warehouses.push(item.warehouse);
            }
        }
    });
    
    return Object.values(grouped).map(item => ({
        ...item,
        warehouse: item.warehouses.length > 1 
            ? `${item.warehouses.length} склада` 
            : item.warehouse
    }));
}

// ============================================
// 📋 ДЕМО-ДАННЫЕ (когда нет токена)
// ============================================

function getDemoStocks() {
    return [
        { nmId: 12345678, sku: 'SKU-001', name: 'Футболка мужская', stock: 150, warehouse: 'Коледино' },
        { nmId: 87654321, sku: 'SKU-002', name: 'Джинсы женские', stock: 45, warehouse: 'Коледино' },
        { nmId: 11223344, sku: 'SKU-003', name: 'Кроссовки Nike', stock: 12, warehouse: 'Казань' },
        { nmId: 55667788, sku: 'SKU-004', name: 'Платье летнее', stock: 200, warehouse: 'Электросталь' },
        { nmId: 99001122, sku: 'SKU-005', name: 'Рюкзак городской', stock: 8, warehouse: 'Коледино' }
    ];
}

function getDemoSales() {
    return {
        12345678: 21,  // 3 в день
        87654321: 14,  // 2 в день
        11223344: 7,   // 1 в день
        55667788: 35,  // 5 в день
        99001122: 28   // 4 в день
    };
}

function getDemoAdvertising() {
    return {
        campaigns: [
            { advertId: 1001, type: 8, status: 9, name: 'Футболки - Весна' },
            { advertId: 1002, type: 8, status: 9, name: 'Джинсы премиум' },
        ],
        balance: 25000,
        currency: 'RUB'
    };
}

/**
 * 🧮 Расчёт прогноза остатков
 */
function calculateForecast(stocks, sales) {
    return stocks.map(item => {
        const salesLast7Days = sales[item.nmId] || 0;
        const avgDailySales = salesLast7Days / 7;
        
        // Главная формула: остаток / средние продажи = дней
        const daysLeft = avgDailySales > 0 
            ? Math.round(item.stock / avgDailySales) 
            : 999; // Если продаж нет - ставим 999
        
        // Определяем статус
        let status = 'ok';      // Зелёный: > 14 дней
        if (daysLeft <= 7) status = 'critical';  // Красный: <= 7 дней
        else if (daysLeft <= 14) status = 'warning'; // Жёлтый: 8-14 дней
        
        return {
            nmId: item.nmId,
            sku: item.sku,
            name: item.name,
            warehouse: item.warehouse,
            currentStock: item.stock,
            salesLast7Days,
            avgDailySales: Math.round(avgDailySales * 10) / 10,
            daysLeft,
            status,
            recommendation: getRecommendation(daysLeft, avgDailySales)
        };
    }).sort((a, b) => a.daysLeft - b.daysLeft); // Сортируем: сначала критичные
}

/**
 * 💡 Рекомендации по пополнению
 */
function getRecommendation(daysLeft, avgDailySales) {
    if (daysLeft <= 7) {
        const needToOrder = Math.ceil(avgDailySales * 30); // На месяц
        return `⚠️ Срочно закажите ${needToOrder} шт. на 30 дней`;
    }
    if (daysLeft <= 14) {
        const needToOrder = Math.ceil(avgDailySales * 21); // На 3 недели
        return `📦 Рекомендуем заказать ${needToOrder} шт.`;
    }
    return '✅ Запас в норме';
}

// ============================================
// 📊 МАРШРУТЫ: РЕКЛАМА
// ============================================

/**
 * GET /api/advertising/campaigns
 * Список рекламных кампаний
 */
app.get('/api/advertising/campaigns', async (req, res) => {
    const result = await wbRequest(
        WB_API.advert,
        '/adv/v1/promotion/count'
    );
    
    if (result.success) {
        res.json(result.data);
    } else {
        // Демо-данные при ошибке
        res.json({
            adverts: [
                { advertId: 1001, type: 'Аукцион', status: 'active', name: 'Футболки - Весна' },
                { advertId: 1002, type: 'Автоматическая', status: 'active', name: 'Джинсы премиум' },
                { advertId: 1003, type: 'Аукцион', status: 'paused', name: 'Кроссовки Nike' }
            ]
        });
    }
});

/**
 * GET /api/advertising/expenses
 * Расходы на рекламу
 */
app.get('/api/advertising/expenses', async (req, res) => {
    // Демо-данные расходов
    res.json({
        success: true,
        period: 'last_7_days',
        totalExpenses: 15420,
        currency: 'RUB',
        campaigns: [
            { id: 1001, name: 'Футболки - Весна', expenses: 5200, clicks: 340, orders: 12, cpo: 433 },
            { id: 1002, name: 'Джинсы премиум', expenses: 7800, clicks: 520, orders: 18, cpo: 433 },
            { id: 1003, name: 'Кроссовки Nike', expenses: 2420, clicks: 180, orders: 5, cpo: 484 }
        ]
    });
});

/**
 * GET /api/advertising/balance
 * Баланс рекламного кабинета
 */
app.get('/api/advertising/balance', async (req, res) => {
    const result = await wbRequest(
        WB_API.advert,
        '/adv/v1/balance'
    );
    
    if (result.success) {
        res.json(result.data);
    } else {
        res.json({ balance: 25000, currency: 'RUB' });
    }
});

// ============================================
// 📈 СВОДНАЯ АНАЛИТИКА
// ============================================

/**
 * GET /api/dashboard
 * Все данные для дашборда одним запросом
 */
app.get('/api/dashboard', async (req, res) => {
    try {
        const [stocks, sales] = await Promise.all([
            getStocksFromWB(),
            getSalesFromWB()
        ]);
        
        const forecast = calculateForecast(stocks, sales);
        
        // Статистика
        const critical = forecast.filter(i => i.status === 'critical').length;
        const warning = forecast.filter(i => i.status === 'warning').length;
        const totalStock = stocks.reduce((sum, i) => sum + i.stock, 0);
        const totalSales = Object.values(sales).reduce((sum, s) => sum + s, 0);
        
        res.json({
            success: true,
            updatedAt: new Date().toISOString(),
            summary: {
                totalProducts: stocks.length,
                totalStock,
                totalSalesLast7Days: totalSales,
                criticalItems: critical,
                warningItems: warning,
                advertisingBalance: 25000
            },
            forecast,
            topSellingItems: forecast
                .sort((a, b) => b.salesLast7Days - a.salesLast7Days)
                .slice(0, 5)
        });
        
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ============================================
// 🏠 ГЛАВНАЯ СТРАНИЦА (Mini App)
// ============================================

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Обработка 404
app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
});

// ============================================
// 🚀 ЗАПУСК СЕРВЕРА
// ============================================

app.listen(PORT, () => {
    console.log('');
    console.log('🚀 ================================');
    console.log('   WB ANALYTICS SERVER STARTED');
    console.log('================================');
    console.log(`📡 Сервер запущен: http://localhost:${PORT}`);
    console.log(`📊 API Dashboard:  http://localhost:${PORT}/api/dashboard`);
    console.log(`📦 API Прогноз:    http://localhost:${PORT}/api/forecast`);
    console.log(`📺 API Реклама:    http://localhost:${PORT}/api/advertising/expenses`);
    console.log('================================');
    console.log('');
});
