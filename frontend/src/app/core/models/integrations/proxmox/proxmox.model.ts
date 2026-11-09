export interface ProxmoxClusterOverview {
  clusterName: string | null;
  quorate: boolean;
  nodesOnline: number;
  nodesTotal: number;
  vmsRunning: number;
  vmsTotal: number;
  containersRunning: number;
  containersTotal: number;
  /** Share of the CPU capacity of online nodes in use, from 0 to 1. */
  cpuUsage: number;
  memoryUsed: number;
  memoryTotal: number;
}

export interface ProxmoxNode {
  name: string;
  online: boolean;
  cpuUsage: number;
  cpuCount: number;
  memoryUsed: number;
  memoryTotal: number;
  diskUsed: number;
  diskTotal: number;
  uptimeSeconds: number;
}

export interface ProxmoxGuest {
  vmid: number;
  name: string | null;
  type: 'qemu' | 'lxc';
  node: string;
  status: string;
  cpuUsage: number;
  memoryUsed: number;
  memoryTotal: number;
  uptimeSeconds: number;
}

export interface ProxmoxStorage {
  name: string;
  /** Null for shared storage, which is the same on every node. */
  node: string | null;
  type: string;
  available: boolean;
  used: number;
  total: number;
}

export interface ProxmoxTask {
  id: string;
  type: string;
  target: string | null;
  node: string;
  user: string;
  result: 'RUNNING' | 'OK' | 'WARNING' | 'FAILED';
  message: string | null;
  startTime: number;
  endTime: number | null;
}

export interface ProxmoxNodeDetails {
  name: string;
  online: boolean;
  pveVersion: string | null;
  kernelVersion: string | null;
  cpuModel: string | null;
  loadAverage: string[];
  swapUsed: number;
  swapTotal: number;
}
