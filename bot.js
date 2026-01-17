/**
 * 🤖 WB Analytics Telegram Bot
 * Бот для запуска Mini App с аналитикой Wildberries
 */

const { Telegraf, Markup } = require('telegraf');
require('dotenv').config();

// ============================================
// 🔧 НАСТРОЙКА БОТА
// ============================================

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

if (!BOT_TOKEN) {
    console.error('❌ Ошибка: TELEGRAM_BOT_TOKEN не найден!');
    console.log('');
    console.log('📝 Как исправить:');
    console.log('   1. Откройте файл .env');
    console.log('   2. Добавьте строку: TELEGRAM_BOT_TOKEN=ваш_токен');
    console.log('   3. Токен получите у @BotFather в Telegram');
    console.log('');
    process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);

// URL вашего Mini App (замените на свой после деплоя)
const MINI_APP_URL = process.env.MINI_APP_URL || 'https://google.com';

// ============================================
// 📨 КОМАНДА /start
// ============================================

bot.start(async (ctx) => {
    const userName = ctx.from.first_name || 'Селлер';
    
    // Красивое приветственное сообщение
    const welcomeMessage = `
🎉 <b>Добро пожаловать в WB Analytics!</b>

Привет, <b>${userName}</b>! 👋

Я помогу тебе отслеживать:
📦 <b>Остатки товаров</b> — прогноз на сколько дней хватит
📈 <b>Продажи</b> — статистика за 7 дней
📺 <b>Рекламу</b> — расходы и эффективность
⚠️ <b>Алерты</b> — уведомления о критических остатках

Нажми кнопку ниже, чтобы открыть аналитику 👇
    `.trim();

    // Отправляем сообщение с кнопкой Mini App
    await ctx.replyWithHTML(welcomeMessage, 
        Markup.inlineKeyboard([
            // Кнопка Web App (откроется внутри Telegram)
            [Markup.button.webApp('📊 Открыть аналитику', MINI_APP_URL)],
            // Обычные кнопки
            [
                Markup.button.callback('❓ Помощь', 'help'),
                Markup.button.callback('⚙️ Настройки', 'settings')
            ]
        ])
    );
});

// ============================================
// 📚 КОМАНДА /help
// ============================================

bot.help(async (ctx) => {
    const helpMessage = `
📚 <b>Справка по WB Analytics</b>

<b>Доступные команды:</b>
/start — Главное меню
/help — Эта справка
/stats — Быстрая статистика
/alerts — Критические остатки

<b>Как пользоваться:</b>
1️⃣ Нажмите "Открыть аналитику"
2️⃣ В настройках введите API-ключ WB
3️⃣ Готово! Данные обновятся автоматически

<b>Где взять API-ключ:</b>
→ seller.wildberries.ru
→ Настройки → Доступ к API
→ Создать новый токен

По вопросам: @ваш_username
    `.trim();

    await ctx.replyWithHTML(helpMessage);
});

// ============================================
// 📊 КОМАНДА /stats — Быстрая статистика
// ============================================

bot.command('stats', async (ctx) => {
    // Здесь можно подтянуть реальные данные из вашего API
    const statsMessage = `
📊 <b>Быстрая статистика</b>

📦 Товаров на складе: <b>5</b>
🛒 Продано за 7 дней: <b>105 шт</b>
⚠️ Критических позиций: <b>2</b>
💰 Баланс рекламы: <b>25 000 ₽</b>

<i>Обновлено: ${new Date().toLocaleString('ru-RU')}</i>

Для подробной аналитики откройте приложение 👇
    `.trim();

    await ctx.replyWithHTML(statsMessage,
        Markup.inlineKeyboard([
            [Markup.button.webApp('📊 Подробная аналитика', MINI_APP_URL)]
        ])
    );
});

// ============================================
// 🔔 КОМАНДА /alerts — Критические остатки
// ============================================

bot.command('alerts', async (ctx) => {
    const alertsMessage = `
🚨 <b>Критические остатки</b>

<b>Требуют пополнения:</b>

1. 🔴 <b>Кроссовки Nike</b>
   Осталось: 12 шт (на 4 дня)
   SKU: SKU-003
   
2. 🔴 <b>Рюкзак городской</b>
   Осталось: 8 шт (на 2 дня)
   SKU: SKU-005

<b>Рекомендация:</b> Срочно закажите поставку!

⏰ <i>Проверка каждые 30 минут</i>
    `.trim();

    await ctx.replyWithHTML(alertsMessage);
});

// ============================================
// 🔘 ОБРАБОТКА CALLBACK-КНОПОК
// ============================================

bot.action('help', async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.replyWithHTML(`
❓ <b>Нужна помощь?</b>

Напишите /help для получения справки
или свяжитесь с поддержкой: @ваш_username
    `.trim());
});

bot.action('settings', async (ctx) => {
    await ctx.answerCbQuery();
    await ctx.replyWithHTML(`
⚙️ <b>Настройки</b>

Для настройки API-ключа откройте приложение и нажмите на шестерёнку в правом верхнем углу.

🔑 Ваш ключ хранится только на вашем устройстве.
    `.trim(),
        Markup.inlineKeyboard([
            [Markup.button.webApp('⚙️ Открыть настройки', MINI_APP_URL)]
        ])
    );
});

// ============================================
// 🚀 ЗАПУСК БОТА
// ============================================

// Обработка ошибок
bot.catch((err, ctx) => {
    console.error('❌ Ошибка бота:', err);
});

// Запуск
bot.launch()
    .then(() => {
        console.log('');
        console.log('🤖 ================================');
        console.log('   WB ANALYTICS BOT STARTED');
        console.log('================================');
        console.log(`📱 Mini App URL: ${MINI_APP_URL}`);
        console.log('✅ Бот запущен и готов к работе!');
        console.log('');
        console.log('💡 Откройте бота в Telegram и напишите /start');
        console.log('================================');
        console.log('');
    });

// Graceful shutdown
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
