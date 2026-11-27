import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';

const prisma = new PrismaClient();

export async function getDashboardStats(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.id || 'default-user-id';

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const [
      totalLeads,
      todayLeads,
      pendingLeads,
      whatsappOpened,
      contactedLeads,
      followUpLeads,
      interestedLeads,
      convertedLeads,
      notInterestedLeads,
      totalWithPhone,
      pendingMessages,
      sentMessages,
      deliveredMessages,
      failedMessages,
      todayFollowUpsCount,
      upcomingFollowUpsCount
    ] = await Promise.all([
      prisma.lead.count({ where: { userId } }),
      prisma.lead.count({ where: { userId, createdAt: { gte: startOfDay, lte: endOfDay } } }),
      prisma.lead.count({ where: { userId, status: 'PENDING' } }),
      prisma.lead.count({ where: { userId, status: 'WHATSAPP_OPENED' } }),
      prisma.lead.count({ where: { userId, status: 'CONTACTED' } }),
      prisma.lead.count({ where: { userId, status: 'FOLLOW_UP' } }),
      prisma.lead.count({ where: { userId, status: 'INTERESTED' } }),
      prisma.lead.count({ where: { userId, status: 'CONVERTED' } }),
      prisma.lead.count({ where: { userId, status: 'NOT_INTERESTED' } }),
      prisma.lead.count({ where: { userId, normalizedPhone: { not: '' } } }),
      prisma.lead.count({ where: { userId, messageStatus: { in: ['NOT_SENT', 'QUEUED', 'PENDING'] } } }),
      prisma.lead.count({ where: { userId, messageStatus: 'SENT' } }),
      prisma.lead.count({ where: { userId, messageStatus: { in: ['DELIVERED', 'READ'] } } }),
      prisma.lead.count({ where: { userId, messageStatus: 'FAILED' } }),
      prisma.followUp.count({ where: { userId, status: 'PENDING', date: { gte: startOfDay, lte: endOfDay } } }),
      prisma.followUp.count({ where: { userId, status: 'PENDING', date: { gt: endOfDay } } })
    ]);

    const remainingToContact = totalWithPhone - contactedLeads - convertedLeads - notInterestedLeads;

    const statusBreakdown = [
      { name: 'Pending', count: pendingLeads, color: '#3B82F6' },
      { name: 'WhatsApp Opened', count: whatsappOpened, color: '#8B5CF6' },
      { name: 'Contacted', count: contactedLeads, color: '#25D366' },
      { name: 'Follow-Up', count: followUpLeads, color: '#F59E0B' },
      { name: 'Interested', count: interestedLeads, color: '#10B981' },
      { name: 'Converted', count: convertedLeads, color: '#059669' },
      { name: 'Not Interested', count: notInterestedLeads, color: '#EF4444' }
    ];

    const categoryGroup = await prisma.lead.groupBy({
      by: ['category'],
      where: { userId },
      _count: { category: true },
      orderBy: { _count: { category: 'desc' } },
      take: 6
    });

    const categoryDistribution = categoryGroup.map((c) => ({
      name: c.category || 'General Business',
      value: c._count.category
    }));

    const recentActivities = await prisma.activityLog.findMany({
      where: { userId },
      orderBy: { timestamp: 'desc' },
      take: 10,
      include: { lead: { select: { businessName: true, phone: true } } }
    });

    const todayFollowUps = await prisma.followUp.findMany({
      where: { userId, date: { gte: startOfDay, lte: endOfDay } },
      include: { lead: true },
      take: 5
    });

    return res.json({
      metrics: {
        totalLeads,
        todayLeads,
        pendingLeads,
        whatsappOpened,
        contactedLeads,
        followUpLeads,
        interestedLeads,
        convertedLeads,
        notInterestedLeads,
        totalWithPhone,
        remainingToContact: Math.max(0, remainingToContact),
        pendingMessages,
        sentMessages,
        deliveredMessages,
        failedMessages,
        todayFollowUpsCount,
        upcomingFollowUpsCount
      },
      statusBreakdown,
      categoryDistribution,
      recentActivities,
      todayFollowUps
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}
