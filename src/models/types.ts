import { type Row } from '../core/config.ts';

export type RouteResult = {
  html?: string;
  status?: number;
  location?: string;
};

export interface BlogSubmission {
  author: string;
  category: string;
  title: string;
  content: string;
  consent?: string;
}

export interface PublicPageModel {
  rows?: Row[];
  activities?: Row[];
  activityTotal?: number;
  sponsorTotal?: number;
  notifications?: Row[];
  sponsors?: Row[];
  students?: Row[];
  studentPage?: number;
  studentTotal?: number;
  studentId?: string;
  blogs?: Row[];
  article?: Row | null;
  recent?: Row[];
  kind?: string;
  blogForm?: { started: string; token: string };
  blogValues?: BlogSubmission;
  blogError?: string;
  blogSubmitted?: boolean;
}
