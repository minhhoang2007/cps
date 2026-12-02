// Force-included into local builds. When the program crashes or is stopped for time, flush what
// it already printed so the output shows how far it got. On Windows it also prints the crash
// address, which the server turns into a line number with addr2line.
#pragma once
#include <csignal>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <iostream>

#ifdef _WIN32
// <windows.h> is not included on purpose: it defines macros such as min, max and small that
// break ordinary contest code. These declarations match the ones in the Windows headers.
struct _EXCEPTION_POINTERS;
struct _SECURITY_ATTRIBUTES;
extern "C" {
__declspec(dllimport) void* __stdcall CreateThread(struct _SECURITY_ATTRIBUTES*, unsigned long long,
                                                   unsigned long(__stdcall*)(void*), void*, unsigned long,
                                                   unsigned long*);
__declspec(dllimport) void* __stdcall OpenThread(unsigned long, int, unsigned long);
__declspec(dllimport) unsigned long __stdcall GetCurrentThreadId(void);
__declspec(dllimport) unsigned long __stdcall SuspendThread(void*);
__declspec(dllimport) void __stdcall Sleep(unsigned long);
__declspec(dllimport) void* __stdcall GetCurrentProcess(void);
__declspec(dllimport) int __stdcall TerminateProcess(void*, unsigned int);
extern char __ImageBase;  // the linker puts this at the start of the loaded exe
__declspec(dllimport) unsigned short __stdcall RtlCaptureStackBackTrace(unsigned long, unsigned long, void**,
                                                                         unsigned long*);
__declspec(dllimport) int __stdcall SetThreadStackGuarantee(unsigned long*);
__declspec(dllimport) long(__stdcall* __stdcall SetUnhandledExceptionFilter(
    long(__stdcall*)(struct _EXCEPTION_POINTERS*)))(struct _EXCEPTION_POINTERS*);
__declspec(dllimport) unsigned int __stdcall SetErrorMode(unsigned int);
}

namespace cps_crash {
struct Record { unsigned long code, flags; void* next; void* address; };
struct Pointers { Record* record; void* context; };

inline void flush_all() {
    std::cout.flush();
    std::fflush(stdout);
    std::cerr.flush();
}
inline void print_trace(void* fault) {
    void* frames[48];
    unsigned short n = RtlCaptureStackBackTrace(0, 48, frames, nullptr);
    // The base lets the server undo address randomization before it asks addr2line.
    // %p prints differently on different C runtimes, so print plain hex numbers.
    auto hex = [](const void* p) { std::fprintf(stderr, " 0x%llx", (unsigned long long)(std::uintptr_t)p); };
    std::fprintf(stderr, "\ncps-crash-at base=0x%llx", (unsigned long long)(std::uintptr_t)&__ImageBase);
    if (fault) hex(fault);
    for (unsigned short i = 0; i < n; i++) hex((char*)frames[i] - 1);  // -1: inside the call
    std::fprintf(stderr, "\n");
    std::fflush(stderr);
}
inline long __stdcall on_exception(struct _EXCEPTION_POINTERS* e) {
    flush_all();
    print_trace(reinterpret_cast<Pointers*>(e)->record->address);
    return 0;  // EXCEPTION_CONTINUE_SEARCH: Windows ends the process with the original exit code
}
inline void on_abort(int) {
    flush_all();
    print_trace(nullptr);
}
// Windows can't ask a process to stop the way SIGTERM does, so the program stops itself just
// before the server would kill it for time, after flushing what it printed.
inline void* main_thread = nullptr;
inline unsigned long __stdcall watchdog(void* ms) {
    Sleep((unsigned long)(std::uintptr_t)ms);
    SuspendThread(main_thread);  // nothing else writes to cout while we flush
    flush_all();
    TerminateProcess(GetCurrentProcess(), 0xC000013A);
    return 0;
}
struct Install {
    Install() {
        if (const char* d = std::getenv("CPS_DEADLINE_MS")) {
            main_thread = OpenThread(0x0002, 0, GetCurrentThreadId());  // THREAD_SUSPEND_RESUME
            CreateThread(nullptr, 0, watchdog, (void*)(std::uintptr_t)std::atol(d), 0, nullptr);
        }
        unsigned long reserve = 1 << 16;  // so the handler still runs after a stack overflow
        SetThreadStackGuarantee(&reserve);
        SetUnhandledExceptionFilter(on_exception);
        std::signal(SIGABRT, on_abort);
        SetErrorMode(0x0001 | 0x0002);  // no "program stopped working" dialog
    }
};
static Install install_cps_crash_;
}  // namespace cps_crash

#else
#include <unistd.h>

namespace cps_crash {
inline void on_signal(int sig) {
    std::cout.flush();
    std::fflush(stdout);
    std::cerr.flush();
    std::signal(sig, SIG_DFL);
    std::raise(sig);
}
struct Install {
    Install() {
        static char alt_stack[1 << 16];  // so the handler also runs after a stack overflow
        stack_t ss{};
        ss.ss_sp = alt_stack;
        ss.ss_size = sizeof(alt_stack);
        sigaltstack(&ss, nullptr);
        struct sigaction sa {};
        sa.sa_handler = on_signal;
        sa.sa_flags = SA_ONSTACK | SA_RESETHAND;
        sigemptyset(&sa.sa_mask);
        for (int s : {SIGSEGV, SIGBUS, SIGFPE, SIGABRT, SIGILL, SIGTERM, SIGXCPU}) sigaction(s, &sa, nullptr);
    }
};
static Install install_cps_crash_;
}  // namespace cps_crash
#endif
