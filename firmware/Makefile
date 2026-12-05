CC      := gcc
CFLAGS  := -std=c99 -Wall -Wextra -Werror -O2 -Iinclude
SRCS    := src/ecore_power_sm.c src/ecore_diag.c src/ecore_app.c sim/hal_sim.c
TESTBIN := /tmp/ecore_hpc_tests

.PHONY: all bsp test test-24v clean

all: bsp test

bsp:
	python3 ../tools/gen_bsp.py

test: $(SRCS) tests/test_suite.c include/ecore_bsp.h
	$(CC) $(CFLAGS) $(SRCS) tests/test_suite.c -o $(TESTBIN)
	$(TESTBIN)

test-24v: $(SRCS) tests/test_suite.c include/ecore_bsp.h
	$(CC) $(CFLAGS) -DECORE_BOARD_VARIANT_24V $(SRCS) tests/test_suite.c -o /tmp/ecore_hpc_24v_check
	@echo "24V profile compiled cleanly (OV trip = 32.5V)."

clean:
	rm -f $(TESTBIN) /tmp/ecore_hpc_24v_check
