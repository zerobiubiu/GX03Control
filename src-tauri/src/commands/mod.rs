//! Tauri 命令层：按职责拆分，跨模块只经各模块 pub(crate) 函数，不渗透 hid/audio 内部。
pub(crate) mod audio;
pub(crate) mod device;
pub(crate) mod firmware;
pub(crate) mod storage;
