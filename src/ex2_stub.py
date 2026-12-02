from typing import Optional, Tuple


class FairScheduler:
    def __init__(self):
        pass

    def submit(self, tenant_id: str, job_id: str, priority: int) -> None:
        raise NotImplementedError

    def next_job(self) -> Optional[Tuple[str, str]]:
        raise NotImplementedError

    def cancel(self, job_id: str) -> bool:
        raise NotImplementedError
