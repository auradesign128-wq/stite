import { IAdmin } from './admin';

declare global {
  namespace Express {
    interface Request {
      admin?: IAdmin;
      adminId?: string;
    }
  }
}

export {};