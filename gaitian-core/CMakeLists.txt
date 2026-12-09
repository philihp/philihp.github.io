# Host build of the pure core and its tests (no ESP-IDF). The firmware itself is
# built by ESPHome from dome-controller.yaml.
cmake_minimum_required(VERSION 3.16)
project(gaitian_core CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
add_compile_options(-Wall -Wextra -Werror)

file(GLOB CORE_SOURCES components/gaitian_dome/*.cpp)
list(FILTER CORE_SOURCES EXCLUDE REGEX "esphome_")
add_library(gaitian_core STATIC ${CORE_SOURCES})

enable_testing()
foreach(t tile_protocol sun_dome sky discovery)
  add_executable(test_${t} test/test_${t}.cpp)
  target_link_libraries(test_${t} gaitian_core)
  add_test(NAME ${t} COMMAND test_${t})
endforeach()

add_executable(sky_dump tools/sky_dump.cpp)
target_link_libraries(sky_dump gaitian_core)
