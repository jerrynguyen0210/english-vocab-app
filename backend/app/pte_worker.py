"""Run the durable PTE practice generation queue."""

import logging
import time

from sqlalchemy.exc import SQLAlchemyError

from app.core.database import get_engine
from app.services.pte_batches import process_one
from app.services.pte_collocations import process_one as process_collocations

logger = logging.getLogger(__name__)


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    engine = get_engine()
    try:
        while True:
            try:
                words_processed = process_one(engine)
                collocations_processed = process_collocations(engine)
                if not words_processed and not collocations_processed:
                    time.sleep(1)
            except SQLAlchemyError:
                logger.error("PTE worker database unavailable; retrying in 5 seconds")
                time.sleep(5)
    except KeyboardInterrupt:
        pass
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
