import 'dotenv/config';
import http from 'http';
import app from './app.js';
import { connectDB } from './config/db.js';
import { attachRealtime } from './services/realtimeService.js';
import { closeExpiredRequests } from './services/customRequestService.js';
import { getJwtSecret } from './services/tokenService.js';

const PORT = process.env.PORT || 5000;

// Ensure admin user configured via env is present, active, and the ONLY admin
const ensureAdminExists = async () => {
  try {
    const { User } = await import('./models/User.js');
    const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase().trim();
    if (!adminEmail) return;

    // Purge old default admin and any duplicate admin accounts
    await User.deleteMany({
      $or: [
        { email: 'admin@meethacart.com' },
        { role: 'admin', email: { $ne: adminEmail } }
      ]
    });

    let admin = await User.findOne({ email: adminEmail });
    if (!admin && process.env.ADMIN_PASSWORD) {
      admin = await User.create({
        name: 'Sindhu Jeswani',
        email: adminEmail,
        password: process.env.ADMIN_PASSWORD,
        role: 'admin',
        isVerified: true,
        sellerStatus: 'approved',
        phone: '03000000001'
      });
      console.log('👑 [Auth] Admin account initialized.');
    } else if (admin) {
      let needsSave = false;
      if (admin.role !== 'admin') { admin.role = 'admin'; needsSave = true; }
      if (!admin.isVerified) { admin.isVerified = true; needsSave = true; }
      if (admin.name !== 'Sindhu Jeswani') { admin.name = 'Sindhu Jeswani'; needsSave = true; }
      if (needsSave) {
        await admin.save();
        console.log('👑 [Auth] Admin account synchronized.');
      }
    }
  } catch (err) {
    console.error('⚠️ [Auth] Warning ensuring admin user:', err.message);
  }
};

// Start Server after DB Connection
const startServer = async () => {
  try {
    getJwtSecret(); // stop here if production has no signing secret
    await connectDB();
    await ensureAdminExists();

    // If categories/items collection is empty, auto-seed initial catalog
    const { Category } = await import('./models/Category.js');
    const catCount = await Category.countDocuments();
    if (catCount === 0) {
      console.log('🌱 [Seeder] Initial database is empty. Auto-seeding catalog...');
      const { seedDatabase } = await import('./scripts/seed.js');
      await seedDatabase();
    }
    const { Item } = await import('./models/Item.js');
    await Item.updateMany(
      { approvalStatus: { $exists: false } },
      { $set: { approvalStatus: 'Approved' } }
    );
    // Close custom requests on time even when nobody is looking at them (SRS 4.24)
    setInterval(() => {
      closeExpiredRequests().catch((err) => console.error('[Requests] Auto-close failed:', err.message));
    }, 60 * 1000).unref();

    const server = http.createServer(app);
    attachRealtime(server);
    server.listen(PORT, () => {
      console.log(`\n🍰 ===============================================`);
      console.log(`🍰 MeethaCart Server running on http://localhost:${PORT}`);
      console.log(`🍰 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`🍰 Email Mode:  ${process.env.EMAIL_MODE || 'dev'}`);
      console.log(`🍰 ===============================================\n`);
    });
  } catch (error) {
    console.error('Fatal: Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();

export default app;
