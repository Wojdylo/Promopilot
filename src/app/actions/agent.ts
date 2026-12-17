"use server";

import { z } from "zod";
import { clearChat } from "@/domain/chat";
import { approveProposal, rejectProposal } from "@/domain/proposals";
import { runAction } from "@/lib/action";

const id = z.string().min(1);

export async function approveProposalAction(proposalId: string) {
  return runAction(proposalId, { schema: id, run: (data, member) => approveProposal(data, member.id) });
}

export async function rejectProposalAction(proposalId: string) {
  return runAction(proposalId, { schema: id, run: (data, member) => rejectProposal(data, member.id) });
}

export async function clearChatAction(eventId: string | null) {
  return runAction(eventId, { schema: id.nullable(), run: (data, member) => clearChat(member.id, data) });
}
