import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { Contact } from "../generated/prisma/client";

export const identifyContact = async (req: Request, res: Response) => {
  const { email, phoneNumber } = req.body;

  if (!email && !phoneNumber) {
    return res.status(400).json({ error: "Email or phoneNumber required" });
  }

  await prisma.$transaction(async (tx: any) => {
    const matchedContacts: Contact[] = await tx.contact.findMany({
      where: {
        OR: [
          { email: email ?? undefined },
          { phoneNumber: phoneNumber ?? undefined },
        ],
      },
      orderBy: { createdAt: "asc" },
    });

    // If no match, create primary
    if (matchedContacts.length === 0) {
      const newContact = await tx.contact.create({
        data: {
          email,
          phoneNumber,
          linkPrecedence: "primary",
        },
      });

      return res.status(200).json({
        contact: {
          primaryContatctId: newContact.id,
          emails: email ? [email] : [],
          phoneNumbers: phoneNumber ? [phoneNumber] : [],
          secondaryContactIds: [],
        },
      });
    }

    // Get all related contacts
    const allRelatedIds = new Set<number>();

    matchedContacts.forEach((c: Contact) => {
      if (c.linkedId) allRelatedIds.add(c.linkedId);
      allRelatedIds.add(c.id);
    });

    const allContacts: Contact[] = await tx.contact.findMany({
      where: {
        OR: [
          { id: { in: Array.from(allRelatedIds) } },
          { linkedId: { in: Array.from(allRelatedIds) } },
        ],
      },
      orderBy: { createdAt: "asc" },
    });

    // Determine true primary (oldest)
    let primary = allContacts.find((c: Contact) => c.linkPrecedence === "primary");

    if (!primary) {
      primary = allContacts[0];
      await tx.contact.update({
        where: { id: primary.id },
        data: { linkPrecedence: "primary", linkedId: null },
      });
    }

    // Merge multiple primaries if exist
    const otherPrimaries = allContacts.filter(
      (c: Contact) => c.linkPrecedence === "primary" && c.id !== primary!.id
    );

    for (const op of otherPrimaries) {
      await tx.contact.update({
        where: { id: op.id },
        data: {
          linkPrecedence: "secondary",
          linkedId: primary.id,
        },
      });
    }

    // Check if new info requires secondary creation
    const emailExists = allContacts.some((c: Contact) => c.email === email);
    const phoneExists = allContacts.some((c: Contact) => c.phoneNumber === phoneNumber);

    if ((email && !emailExists) || (phoneNumber && !phoneExists)) {
      await tx.contact.create({
        data: {
          email,
          phoneNumber,
          linkPrecedence: "secondary",
          linkedId: primary.id,
        },
      });
    }

    // Fetch final tree
    const finalContacts: Contact[] = await tx.contact.findMany({
      where: {
        OR: [{ id: primary.id }, { linkedId: primary.id }],
      },
      orderBy: { createdAt: "asc" },
    });

    const emails = Array.from(
      new Set(finalContacts.map((c: Contact) => c.email).filter(Boolean))
    ) as string[];

    const phoneNumbers = Array.from(
      new Set(finalContacts.map((c: Contact) => c.phoneNumber).filter(Boolean))
    ) as string[];

    const secondaryContactIds = finalContacts
      .filter((c: Contact) => c.linkPrecedence === "secondary")
      .map((c: Contact) => c.id);

    return res.status(200).json({
      contact: {
        primaryContatctId: primary.id,
        emails,
        phoneNumbers,
        secondaryContactIds,
      },
    });
  });
};