cmake_minimum_required(VERSION 3.16)
project(ecore_hpc_firmware C)

set(CMAKE_C_STANDARD 99)
set(CMAKE_C_STANDARD_REQUIRED ON)

option(ECORE_VARIANT_24V "Enable 24V relay profile (ONLY after confirming hardware BOM!)" OFF)

add_library(ecore_core STATIC
    src/ecore_power_sm.c
    src/ecore_diag.c
    src/ecore_app.c
)
target_include_directories(ecore_core PUBLIC include)
if(ECORE_VARIANT_24V)
    target_compile_definitions(ecore_core PUBLIC ECORE_BOARD_VARIANT_24V)
endif()

add_executable(ecore_unit_tests
    sim/hal_sim.c
    tests/test_suite.c
)
target_link_libraries(ecore_unit_tests PRIVATE ecore_core)
enable_testing()
add_test(NAME ecore_unit_tests COMMAND ecore_unit_tests)
