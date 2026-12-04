/** 命名配置档案；data 为序列化的 SavedConfig（entities/eq）。 */
export interface ProfileRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  data: string;
}
