import React from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('KairoPro ErrorBoundary caught:', error, info?.componentStack);
  }

  handleRecoverHome = () => {
    try {
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    } catch {
      // ignore
    }
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[100dvh] w-full flex items-center justify-center p-5 bg-[#F4F6FA] text-[#111111]">
        <div className="w-full max-w-md rounded-3xl bg-white border border-[#EAEEF4] shadow-[0_20px_54px_rgba(15,23,42,0.12)] p-6 space-y-4 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FFF0F2] text-[#E11D48] flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-black text-[#111111]">
              ระบบพบข้อผิดพลาดชั่วคราว
            </h2>
            <p className="text-xs font-medium text-[#64748B] leading-relaxed">
              ไม่ต้องกังวล ข้อมูลพอร์ต รายการโปรด และโน้ตทั้งหมดของคุณยังปลอดภัยครบ 100%
            </p>
          </div>

          {this.state.errorMessage && (
            <div className="rounded-xl bg-[#FAFBFD] border border-[#EAEEF4] px-3 py-2 text-[11px] font-mono text-[#64748B] break-words">
              {this.state.errorMessage}
            </div>
          )}

          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRecoverHome}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#111111] text-white text-xs font-extrabold cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-[#5DF591]" />
              <span>กลับหน้าหลักทันที</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F4F6FA] hover:bg-[#EAEFF5] text-[#111111] text-xs font-extrabold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>โหลดใหม่</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
