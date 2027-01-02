<div align="center"><img src="./maker-banner.webp" width="100%" alt="MAKER BOY BLACK"/><img src="https://readme-typing-svg.herokuapp.com?font=Orbitron&size=35&duration=2500&pause=700&color=00CFFF&center=true&vCenter=true&width=850&lines=MAKER+CHANNEL+MESSAGES;SMART+CHANNEL+AUTOMATION;SYSTEM+READY+FOR+THE+FUTURE" width="100%"/>📡 MAKER CHANNEL MESSAGES

NEXT-GENERATION WHATSAPP CHANNEL AUTOMATION

<img src="https://img.shields.io/badge/SMART-AUTOMATION-00CFFF?style=for-the-badge&labelColor=080D16"/>
<img src="https://img.shields.io/badge/WHATSAPP-CHANNELS-25D366?style=for-the-badge&logo=whatsapp&logoColor=white"/>
<img src="https://img.shields.io/badge/POWERED%20BY-MAKER%20BOY%20BLACK-00BFFF?style=for-the-badge"/>⚡ AUTOMATE. CONNECT. LEAD. ⚡

<a href="https://whatsapp.com/channel/0029VbBxpbWGehEFobmStf1s">
<img src="https://img.shields.io/badge/🟢%20JOIN%20OUR%20WHATSAPP%20CHANNEL-25D366?style=for-the-badge&logo=whatsapp&logoColor=white"/>
</a></div>---

<div align="center">🌐 SYSTEM OVERVIEW

<img src="https://capsule-render.vercel.app/api?type=rect&color=0:050B18,50:003B66,100:00CFFF&height=4&section=header" width="100%"/>SMART TECHNOLOGY. SEAMLESS COMMUNICATION.

</div>🚀 ABOUT THE PROJECT

MAKER CHANNEL MESSAGES is a smart WhatsApp Channel automation project developed by MAKER BOY BLACK.

Connecting people through intelligent automation.

⚡ CORE FEATURES

ICON| SYSTEM MODULE| PURPOSE
📢| Channel Updates| Announcements
🤖| Bot Notifications| Instant updates
⚡| Message Automation| Smart delivery
📡| Channel Management| Easy control
🛠️| Update Management| Organized updates
🔗| Bot Integration| MAKER BOT connection

🎯 AUTOMATION CENTER

<div align="center"><img src="https://img.shields.io/badge/01-CHANNEL%20ANNOUNCEMENTS-00BFFF?style=for-the-badge"/><br/><br/>

<img src="https://img.shields.io/badge/02-BOT%20UPDATES-00BFFF?style=for-the-badge"/><br/><br/>

<img src="https://img.shields.io/badge/03-SYSTEM%20NOTIFICATIONS-00BFFF?style=for-the-badge"/><br/><br/>

<img src="https://img.shields.io/badge/04-IMPORTANT%20MESSAGES-00BFFF?style=for-the-badge"/></div>🖥️ DASHBOARD EXPERIENCE

<div align="center">CONTROL YOUR CHANNELS.

MONITOR • MANAGE • AUTOMATE

<img src="https://img.shields.io/badge/STATUS-SMART%20AUTOMATION-00CFFF?style=for-the-badge"/>
<img src="https://img.shields.io/badge/POWER-MAKER%20SYSTEM-25D366?style=for-the-badge"/></div>🤝 DEVELOPER COMMUNITY

EXPLORE. CREATE. INNOVATE.

Built to inspire developers and encourage collaboration.

---

<div align="center"><img src="https://capsule-render.vercel.app/api?type=rect&color=0:050B18,50:003B66,100:00CFFF&height=4&section=footer" width="100%"/>⚡ THE FUTURE IS AUTOMATED ⚡

POWERED BY MAKER BOY BLACK

BUILD SMART. STAY CONNECTED.

<a href="https://whatsapp.com/channel/0029VbBxpbWGehEFobmStf1s">
<img src="https://img.shields.io/badge/JOIN%20THE%20MAKER%20COMMUNITY-25D366?style=for-the-badge&logo=whatsapp&logoColor=white"/>
</a></div>

---

## Server configuration

The production dashboard stores messages, approval states, settings, and delivery history in the private `maker_private.channel_message_store` table in the shared MAKER-HOSTING Supabase project. The repository `messages.json` file is used only once to seed the database when the table has no row.

Required Heroku Config Vars for this app:

- `DATABASE_URL`: Supabase PostgreSQL **Session Pooler** connection URI for project `nawwqrrljaxxrnxfamke`. Keep the URI private; do not commit it.
- `ADMIN_KEY`: dashboard admin key.
- `BOT_URL`: base URL of the deployed MAKER-BOT app.
- `BOT_API_KEY`: must exactly match `CHANNEL_API_KEY` in MAKER-BOT.
- `WEBHOOK_SECRET`: GitHub webhook secret, if GitHub webhook drafts are enabled.

If `DATABASE_URL` is missing, data API requests return a clear server error rather than silently saving live records to Heroku's temporary filesystem.
