import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DEV_USER_ID = 'dev-user';

async function main(): Promise<void> {
  await prisma.user.upsert({
    where: { id: DEV_USER_ID },
    update: {},
    create: {
      id: DEV_USER_ID,
      email: 'dev@example.com',
      passwordHash: 'development-only-password-hash',
      name: '开发演示用户',
      role: 'owner',
      status: 'active'
    }
  });

  const platforms = [
    { code: 'wechat_official', name: '微信公众号', homepageUrl: 'https://mp.weixin.qq.com' },
    { code: 'bilibili', name: 'B站', homepageUrl: 'https://www.bilibili.com' },
    { code: 'douyin', name: '抖音', homepageUrl: 'https://www.douyin.com' },
    { code: 'wechat_channels', name: '视频号', homepageUrl: 'https://channels.weixin.qq.com' },
    { code: 'xiaohongshu', name: '小红书', homepageUrl: 'https://www.xiaohongshu.com' }
  ];

  for (const platform of platforms) {
    await prisma.platform.upsert({
      where: { code: platform.code },
      update: {
        name: platform.name,
        homepageUrl: platform.homepageUrl,
        status: 'active'
      },
      create: {
        code: platform.code,
        name: platform.name,
        homepageUrl: platform.homepageUrl,
        status: 'active'
      }
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
    console.log(`Seed completed. Use x-user-id: ${DEV_USER_ID}`);
  })
  .catch(async (error: unknown) => {
    await prisma.$disconnect();
    console.error('Seed failed', error);
    process.exit(1);
  });
